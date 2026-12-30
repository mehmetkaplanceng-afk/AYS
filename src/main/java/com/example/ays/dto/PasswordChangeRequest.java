package com.example.ays.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class PasswordChangeRequest {

    @NotBlank
    private String currentPassword;

    @Size(min = 8, max = 72)
    @NotBlank
    private String newPassword;

    /** false ise oturum tarayıcı kapanınca biter; belirtilmezse hatırlanır. */
    private boolean remember = true;
}
