package com.example.ays.dto;

/** Şifre ve gizli anahtar bilerek yer almaz; panel yalnızca tanımlı olup olmadıklarını bilir. */
public record SettingsResponse(boolean mailEnabled, String baseUrl, String mailHost, Integer mailPort,
                               String mailAddress, boolean recaptchaEnabled, String recaptchaSiteKey) {
}
