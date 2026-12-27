package com.example.ays.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class RecaptchaSettingsRequest {

    @NotBlank
    @Size(max = 255)
    private String recaptchaSiteKey;

    @NotBlank
    @Size(max = 255)
    private String recaptchaSecretKey;

    /** Yeni site anahtarıyla gösterilen kutudan gelen yanıt; anahtarların çalıştığını kanıtlar. */
    private String recaptchaToken;
}
