package com.example.ays.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.DynamicUpdate;

/**
 * Yönetici panelinden girilen ayarlar; tabloda tek satır bulunur. Şifre ve gizli anahtar API'den geri
 * verilmez, bu yüzden bu sınıf yanıt olarak döndürülmemelidir.
 */
@Entity
@Table(name = "app_settings")
@DynamicUpdate
@Getter
@Setter
public class AppSettings {

    public static final long ID = 1L;

    @Id
    private Long id = ID;

    /** Şifre yenileme e-postasındaki bağlantının başı, ör. http://localhost:8081 */
    private String baseUrl;

    private String mailHost;
    private Integer mailPort;
    /** Hem sunucuya giriş adı hem gönderen adresi. */
    private String mailAddress;
    private String mailPassword;

    private String recaptchaSiteKey;
    private String recaptchaSecretKey;

    /** Telefon bildirimlerinin imza anahtarları; ilk gerektiğinde üretilir. */
    private String pushPublicKey;
    @Column(length = 500)
    private String pushPrivateKey;

    public boolean hasMail() {
        return mailHost != null;
    }

    public boolean hasRecaptcha() {
        return recaptchaSiteKey != null;
    }
}
