package com.example.ays.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class BankAccountUpdateRequest {

    @NotBlank
    @Size(max = 255)
    private String accountName;

    @NotBlank
    @Size(max = 255)
    private String iban;

    private boolean shownToResidents;
}
