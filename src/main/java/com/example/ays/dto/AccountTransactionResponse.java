package com.example.ays.dto;

import com.example.ays.enums.TransactionType;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** Hesap hareketi. {@code reversal}, silinen bir gider veya aidatın ters kaydı olduğunu gösterir. */
public record AccountTransactionResponse(Long id, TransactionType type, BigDecimal amount, String description,
                                         LocalDateTime transactionDate, boolean reversal) {
}
