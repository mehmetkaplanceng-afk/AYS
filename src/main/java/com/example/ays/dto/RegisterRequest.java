package com.example.ays.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class RegisterRequest {

    @NotBlank
    @Size(max = 255)
    private String fullName;

    @Email
    @NotBlank
    @Size(max = 255)
    private String email;

    @Size(min = 8, max = 72)
    @NotBlank
    private String password;

    private String recaptchaToken;
}
