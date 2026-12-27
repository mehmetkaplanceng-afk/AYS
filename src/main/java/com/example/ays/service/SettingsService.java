package com.example.ays.service;

import com.example.ays.dto.MailSettingsRequest;
import com.example.ays.dto.RecaptchaSettingsRequest;
import com.example.ays.dto.SettingsResponse;
import com.example.ays.entity.AppSettings;
import com.example.ays.repository.AppSettingsRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.stereotype.Service;

import java.util.Objects;

/**
 * Yönetici panelindeki e-posta ve reCAPTCHA ayarları. Ayarlar önce denenir, çalışmıyorsa kaydedilmez;
 * hatalı bir reCAPTCHA anahtarı yönetici dahil herkesin girişini engellerdi.
 */
@Service
@RequiredArgsConstructor
public class SettingsService {

    private static final Logger log = LoggerFactory.getLogger(SettingsService.class);

    private final AppSettingsRepository settingsRepository;
    private final MailSenderFactory mailSenderFactory;
    private final RecaptchaService recaptchaService;

    public AppSettings current() {
        return settingsRepository.findById(AppSettings.ID).orElseGet(AppSettings::new);
    }

    public SettingsResponse describe() {
        AppSettings settings = current();
        return new SettingsResponse(settings.hasMail(), settings.getBaseUrl(), settings.getMailHost(),
                settings.getMailPort(), settings.getMailAddress(), settings.hasRecaptcha(), settings.getRecaptchaSiteKey());
    }

    /** Ayarları, yöneticinin adresine deneme e-postası göndererek doğrular. */
    public SettingsResponse saveMail(MailSettingsRequest request, String testRecipient) {
        AppSettings settings = current();
        String password = request.getMailPassword() == null ? "" : request.getMailPassword().strip();
        boolean sameAccount = Objects.equals(settings.getMailHost(), request.getMailHost())
                && Objects.equals(settings.getMailPort(), request.getMailPort())
                && Objects.equals(settings.getMailAddress(), request.getMailAddress());
        if (!password.isEmpty()) {
            // Google uygulama şifresini dörderli gruplar halinde, aralarında boşlukla gösterir
            settings.setMailPassword(request.getMailHost().equalsIgnoreCase("smtp.gmail.com")
                    ? password.replaceAll("\\s", "") : password);
        } else if (!sameAccount || settings.getMailPassword() == null) {
            // Kayıtlı şifre başka bir sunucuya gönderilmez
            throw new IllegalArgumentException("E-posta şifresini yazın.");
        }
        settings.setMailHost(request.getMailHost());
        settings.setMailPort(request.getMailPort());
        settings.setMailAddress(request.getMailAddress());
        settings.setBaseUrl(request.getBaseUrl().replaceAll("/+$", ""));

        sendTestMail(settings, testRecipient);
        settingsRepository.save(settings);
        return describe();
    }

    private void sendTestMail(AppSettings settings, String recipient) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(settings.getMailAddress());
        message.setTo(recipient);
        message.setSubject("AYS deneme e-postası");
        message.setText("E-posta ayarları çalışıyor. Şifresini unutanlara yenileme bağlantısı bu adresten gönderilecek.");
        try {
            mailSenderFactory.create(settings).send(message);
        } catch (MailAuthenticationException e) {
            throw new IllegalArgumentException("E-posta adresi veya şifre kabul edilmedi. "
                    + "Gmail kullanıyorsanız normal şifreniz yerine uygulama şifresi yazın.");
        } catch (MailException e) {
            log.warn("Deneme e-postası gönderilemedi", e);
            throw new IllegalArgumentException("Deneme e-postası gönderilemedi. Sunucu adını, portu ve internet bağlantınızı kontrol edin.");
        }
    }

    public SettingsResponse removeMail() {
        AppSettings settings = current();
        settings.setMailHost(null);
        settings.setMailPort(null);
        settings.setMailAddress(null);
        settings.setMailPassword(null);
        settingsRepository.save(settings);
        return describe();
    }

    public SettingsResponse saveRecaptcha(RecaptchaSettingsRequest request) {
        String secretKey = request.getRecaptchaSecretKey().strip();
        recaptchaService.verify(secretKey, request.getRecaptchaToken());
        AppSettings settings = current();
        settings.setRecaptchaSiteKey(request.getRecaptchaSiteKey().strip());
        settings.setRecaptchaSecretKey(secretKey);
        settingsRepository.save(settings);
        return describe();
    }

    public SettingsResponse removeRecaptcha() {
        AppSettings settings = current();
        settings.setRecaptchaSiteKey(null);
        settings.setRecaptchaSecretKey(null);
        settingsRepository.save(settings);
        return describe();
    }

    /** Giriş ekranında gösterilecek anahtar; doğrulama kapalıysa {@code null}. */
    public String activeRecaptchaSiteKey() {
        return recaptchaService.isAllowed() ? current().getRecaptchaSiteKey() : null;
    }

    /** Doğrulama açıksa ziyaretçinin robot olmadığını denetler. */
    public void requireHuman(String recaptchaToken) {
        AppSettings settings = current();
        if (recaptchaService.isAllowed() && settings.hasRecaptcha()) {
            recaptchaService.verify(settings.getRecaptchaSecretKey(), recaptchaToken);
        }
    }
}
