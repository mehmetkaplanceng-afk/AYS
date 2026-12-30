package com.example.ays.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Setter
public class DuesBulkRequest {

    @NotNull
    @DecimalMin(value = "0.01")
    @Digits(integer = 17, fraction = 2)
    private BigDecimal amount;

    @NotNull
    private LocalDate dueDate;

    /** Kaç ay için ekleneceği; son ödeme tarihi her ay aynı güne gelir. */
    @Min(1)
    @Max(12)
    private int months = 1;
}
