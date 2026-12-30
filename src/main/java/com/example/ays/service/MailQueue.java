package com.example.ays.service;

import com.example.ays.entity.AppSettings;
import com.example.ays.exception.ServiceUnavailableException;
import jakarta.annotation.PreDestroy;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** E-postaları istekleri bekletmeden, sırayla gönderir. */
@Component
@RequiredArgsConstructor
public class MailQueue {

    private static final Logger log = LoggerFactory.getLogger(MailQueue.class);

    private final SettingsService settingsService;
    private final MailSenderFactory mailSenderFactory;
    private final ExecutorService queue = new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(2000));

    public void requireEnabled() {
        if (!isEnabled()) {
            throw new ServiceUnavailableException("E-posta gönderimi ayarlanmamış. Genel yönetici, Ayarlar sayfasından açabilir.");
        }
    }

    public boolean isEnabled() {
        return settingsService.current().hasMail();
    }

    public String baseUrl() {
        return settingsService.current().getBaseUrl();
    }

    /** {@code afterSent}, yalnızca e-posta gönderilebildiyse çalışır. */
    public void send(String to, String subject, String text, Runnable afterSent) {
        try {
            queue.execute(() -> sendNow(to, subject, text, afterSent));
        } catch (RejectedExecutionException e) {
            log.warn("E-posta sırası dolu, ileti atlandı: {}", subject);
        }
    }

    private void sendNow(String to, String subject, String text, Runnable afterSent) {
        try {
            AppSettings settings = settingsService.current();
            if (!settings.hasMail()) {
                return;
            }
            JavaMailSender sender = mailSenderFactory.create(settings);
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, "UTF-8");
            helper.setFrom(settings.getMailAddress());
            helper.setTo(to);
            helper.setSubject(subject.replaceAll("\\s+", " "));
            helper.setText(text);
            sender.send(message);
            afterSent.run();
        } catch (Exception e) {
            log.warn("E-posta gönderilemedi: {}", subject, e);
        }
    }

    @PreDestroy
    void stop() {
        queue.shutdown();
    }
}
