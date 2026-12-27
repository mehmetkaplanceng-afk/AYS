package com.example.ays.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class MailSettingsRequest {

    @Email
    @NotBlank
    @Size(max = 255)
    private String mailAddress;

    /** Boş bırakılırsa kayıtlı şifre korunur. */
    @Size(max = 255)
    private String mailPassword;

    @NotBlank
    @Size(max = 255)
    @Pattern(regexp = "[A-Za-z0-9.-]*", message = "yalnızca sunucu adı yazın, ör. smtp.gmail.com")
    private String mailHost;

    @NotNull
    @Min(1)
    @Max(65535)
    private Integer mailPort;

    @NotBlank
    @Size(max = 255)
    @Pattern(regexp = "https?://[^\\s/?#<>\"']+/?", message = "http:// veya https:// ile başlayan bir adres yazın")
    private String baseUrl;
}
