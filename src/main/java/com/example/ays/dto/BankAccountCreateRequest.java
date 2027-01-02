package com.example.ays.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
public class BankAccountCreateRequest {

    @NotBlank
    @Size(max = 255)
    private String accountName;

    @NotBlank
    @Size(max = 255)
    private String iban;

    @NotNull
    @DecimalMin(value = "0.00")
    @Digits(integer = 17, fraction = 2)
    private BigDecimal balance;

    @NotBlank
    @Size(min = 3, max = 3)
    private String currency;

    private boolean shownToResidents;
}
