package com.example.ays.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class LoginRequest {

    @Email
    @NotBlank
    @Size(max = 255)
    private String email;

    @NotBlank
    private String password;

    private String recaptchaToken;

    /** false ise oturum tarayıcı kapanınca biter; belirtilmezse hatırlanır. */
    private boolean remember = true;
}
