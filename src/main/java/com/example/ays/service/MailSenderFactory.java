package com.example.ays.service;

import com.example.ays.entity.AppSettings;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Component;

import java.util.Properties;

/** Paneldeki ayarlardan e-posta göndericisi oluşturur. Bağlantı her zaman şifrelidir. */
@Component
public class MailSenderFactory {

    private static final int IMPLICIT_TLS_PORT = 465;
    private static final String TIMEOUT_MILLIS = "10000";

    private final boolean requireTls;

    public MailSenderFactory(@Value("${ays.mail.require-tls}") boolean requireTls) {
        this.requireTls = requireTls;
    }

    public JavaMailSender create(AppSettings settings) {
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost(settings.getMailHost());
        sender.setPort(settings.getMailPort());
        sender.setDefaultEncoding("UTF-8");
        Properties properties = sender.getJavaMailProperties();
        properties.setProperty("mail.smtp.connectiontimeout", TIMEOUT_MILLIS);
        properties.setProperty("mail.smtp.timeout", TIMEOUT_MILLIS);
        properties.setProperty("mail.smtp.writetimeout", TIMEOUT_MILLIS);
        if (requireTls) {
            sender.setUsername(settings.getMailAddress());
            sender.setPassword(settings.getMailPassword());
            properties.setProperty("mail.smtp.auth", "true");
            properties.setProperty("mail.smtp.ssl.checkserveridentity", "true");
            if (settings.getMailPort() == IMPLICIT_TLS_PORT) {
                properties.setProperty("mail.smtp.ssl.enable", "true");
            } else {
                properties.setProperty("mail.smtp.starttls.enable", "true");
                properties.setProperty("mail.smtp.starttls.required", "true");
            }
        }
        return sender;
    }
}
