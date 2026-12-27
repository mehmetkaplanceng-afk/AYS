package com.example.ays.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

/** E-postadaki bağlantıyla yeni şifre belirleme isteği. */
@Getter
@Setter
public class ResetPasswordRequest {

    @NotBlank
    private String token;

    @Size(min = 8, max = 72)
    @NotBlank
    private String newPassword;
}
