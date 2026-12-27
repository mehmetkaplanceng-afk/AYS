package com.example.ays.dto;

/** Giriş ekranının ihtiyaç duyduğu, herkese açık ayarlar. */
public record AuthConfigResponse(String recaptchaSiteKey, boolean passwordResetEnabled) {
}
