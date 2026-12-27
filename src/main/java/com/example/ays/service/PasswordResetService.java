package com.example.ays.service;

import com.example.ays.dto.AuthResponse;
import com.example.ays.entity.AppSettings;
import com.example.ays.entity.AppUser;
import com.example.ays.entity.PasswordResetToken;
import com.example.ays.exception.ServiceUnavailableException;
import com.example.ays.repository.PasswordResetTokenRepository;
import jakarta.annotation.PreDestroy;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Şifresini unutan kullanıcıya e-postayla tek kullanımlık bağlantı gönderir. */
@Service
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    private static final Duration LIMIT_PERIOD = Duration.ofHours(1);

    private final AuthService authService;
    private final PasswordResetTokenRepository resetTokens;
    private final RateLimiter rateLimiter;
    private final TransactionTemplate transaction;
    private final SettingsService settingsService;
    private final MailSenderFactory mailSenderFactory;
    private final Duration maxAge;
    private final ExecutorService mailQueue =
            new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(100));

    public PasswordResetService(AuthService authService,
                                PasswordResetTokenRepository resetTokens,
                                RateLimiter rateLimiter,
                                TransactionTemplate transaction,
                                SettingsService settingsService,
                                MailSenderFactory mailSenderFactory,
                                @Value("${ays.password-reset.max-age}") Duration maxAge) {
        this.authService = authService;
        this.resetTokens = resetTokens;
        this.rateLimiter = rateLimiter;
        this.transaction = transaction;
        this.settingsService = settingsService;
        this.mailSenderFactory = mailSenderFactory;
        this.maxAge = maxAge;
    }

    public boolean isEnabled() {
        return settingsService.current().hasMail();
    }

    /**
     * Adres kayıtlı olsun olmasın aynı şekilde ve aynı sürede sonuçlanır; böylece bu istekle kimlerin
     * kayıtlı olduğu öğrenilemez. Kullanıcıyı bulma ve gönderme işi bu yüzden arka planda yapılır.
     */
    public void requestReset(String email, String clientIp) {
        if (!isEnabled()) {
            throw new ServiceUnavailableException(
                    "E-posta gönderimi henüz ayarlanmamış. Yeni şifre için site yöneticinize başvurun.");
        }
        rateLimiter.acquire("reset-ip:" + clientIp, 10, LIMIT_PERIOD);
        rateLimiter.acquire("reset:" + email.toLowerCase(Locale.ROOT), 3, LIMIT_PERIOD);
        try {
            mailQueue.execute(() -> sendLink(email));
        } catch (RejectedExecutionException e) {
            throw new ServiceUnavailableException("Şu anda çok yoğunuz. Lütfen biraz sonra tekrar deneyin.");
        }
    }

    private void sendLink(String email) {
        try {
            AppUser user = authService.findByEmail(email).orElse(null);
            AppSettings settings = settingsService.current();
            if (user == null || !settings.hasMail()) {
                return;
            }
            String token = SecureTokens.create();
            transaction.executeWithoutResult(status -> {
                resetTokens.deleteAllOfUser(user.getId());
                resetTokens.save(PasswordResetToken.builder()
                        .tokenHash(SecureTokens.hash(token))
                        .user(user)
                        .createdAt(LocalDateTime.now())
                        .build());
            });
            // İstekte yazılan adrese değil, kayıtlı adrese gönderilir
            JavaMailSender mailSender = mailSenderFactory.create(settings);
            mailSender.send(createMail(mailSender.createMimeMessage(), settings, user.getEmail(), token));
        } catch (Exception e) {
            log.error("Şifre sıfırlama e-postası gönderilemedi", e);
        }
    }

    /**
     * Bağlantının adresi istekten değil ayardan alınır; aksi halde sahte bir Host başlığıyla anahtar
     * başka bir siteye yönlendirilebilirdi. Anahtar "#" sonrasında durduğu için sunucu günlüklerine düşmez.
     */
    private MimeMessage createMail(MimeMessage message, AppSettings settings, String to, String token)
            throws MessagingException {
        String link = settings.getBaseUrl() + "/#sifre-yenile=" + token;
        long minutes = maxAge.toMinutes();
        MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
        helper.setFrom(settings.getMailAddress());
        helper.setTo(to);
        helper.setSubject("AYS şifre yenileme");
        helper.setText("""
                Merhaba,

                AYS hesabınız için yeni şifre belirleme isteği aldık. Yeni şifrenizi bu bağlantıdan belirleyebilirsiniz:

                %s

                Bağlantı %d dakika geçerlidir ve bir kez kullanılabilir.
                Bu isteği siz yapmadıysanız bu e-postayı dikkate almayın; şifreniz değişmez.
                """.formatted(link, minutes), """
                <div style="font-family:Segoe UI,Arial,sans-serif;font-size:16px;line-height:1.6;color:#17211f;max-width:520px">
                  <p>Merhaba,</p>
                  <p>AYS hesabınız için yeni şifre belirleme isteği aldık.</p>
                  <p><a href="%1$s" style="display:inline-block;padding:12px 22px;background:#0f6b5c;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:600">Yeni şifre belirle</a></p>
                  <p>Bağlantı %2$d dakika geçerlidir ve bir kez kullanılabilir. Düğme çalışmazsa bu adresi tarayıcınıza yapıştırın:<br>%1$s</p>
                  <p>Bu isteği siz yapmadıysanız bu e-postayı dikkate almayın; şifreniz değişmez.</p>
                </div>
                """.formatted(link, minutes));
        return message;
    }

    /** Yeni şifreyi kaydeder ve kullanıcıyı giriş yapmış sayar. */
    public AuthResponse resetPassword(String token, String newPassword) {
        return transaction.execute(status -> {
            LocalDateTime oldestValid = LocalDateTime.now().minus(maxAge);
            Long userId = resetTokens.findByTokenHash(SecureTokens.hash(token))
                    .filter(saved -> saved.getCreatedAt().isAfter(oldestValid))
                    .map(saved -> saved.getUser().getId())
                    .orElseThrow(PasswordResetService::invalidLink);
            if (resetTokens.deleteAllOfUser(userId) == 0) {
                throw invalidLink();
            }
            return authService.createToken(authService.resetPassword(userId, newPassword));
        });
    }

    private static IllegalArgumentException invalidLink() {
        return new IllegalArgumentException("Bağlantı geçersiz, kullanılmış veya süresi dolmuş. Yeni bir bağlantı isteyin.");
    }

    @PreDestroy
    void stopQueue() {
        mailQueue.shutdown();
    }
}
