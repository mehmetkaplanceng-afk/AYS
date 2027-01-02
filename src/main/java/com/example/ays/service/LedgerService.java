package com.example.ays.service;

import com.example.ays.entity.BankAccount;
import com.example.ays.entity.BankTransaction;
import com.example.ays.enums.TransactionType;
import com.example.ays.exception.InsufficientBalanceException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.BankAccountRepository;
import com.example.ays.repository.BankTransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class LedgerService {

    static final String REVERSAL_PREFIX = "İptal - ";
    private static final int MAX_DESCRIPTION_LENGTH = 255;

    private final BankAccountRepository bankAccountRepository;
    private final BankTransactionRepository bankTransactionRepository;

    /**
     * Hesabın bakiyesini değiştirir ve hareketi kaydeder. Hesap satırı, çağıranın transaction'ı bitene kadar
     * kilitli kalır; böylece aynı anda gelen işlemler birbirinin yazdığı bakiyeyi ezmez.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public BankTransaction recordTransaction(Long buildingId, Long bankAccountId, TransactionType type, BigDecimal amount, String description) {
        BankAccount account = bankAccountRepository.findWithLockByIdAndBuildingId(bankAccountId, buildingId)
                .orElseThrow(() -> new ResourceNotFoundException("Banka hesabı bulunamadı: " + bankAccountId));

        if (!isLira(account)) {
            throw new IllegalArgumentException("Aidat ve giderler yalnızca TL hesaplara işlenir: " + account.getAccountName());
        }
        if (type == TransactionType.EXPENSE) {
            if (account.getBalance().compareTo(amount) < 0) {
                throw new InsufficientBalanceException("Hesapta yeterli bakiye yok: " + account.getAccountName());
            }
            account.setBalance(account.getBalance().subtract(amount));
        } else {
            account.setBalance(account.getBalance().add(amount));
        }

        return bankTransactionRepository.save(BankTransaction.builder()
                .bankAccount(account)
                .type(type)
                .amount(amount)
                .description(description.substring(0, Math.min(description.length(), MAX_DESCRIPTION_LENGTH)))
                .transactionDate(LocalDateTime.now())
                .build());
    }

    /** Tutarlar TL'dir; kur bilinmeden döviz hesabının bakiyesine eklenemez. */
    static boolean isLira(BankAccount account) {
        return Set.of("TRY", "TL", "₺").contains(account.getCurrency().trim().toUpperCase(Locale.ROOT));
    }

    /** Hareketi silmek yerine ters kaydını ekler; hesap geçmişi bakiyeyle tutarlı kalır. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void reverse(BankTransaction transaction) {
        TransactionType opposite = transaction.getType() == TransactionType.INCOME ? TransactionType.EXPENSE : TransactionType.INCOME;
        recordTransaction(transaction.getBankAccount().getBuilding().getId(), transaction.getBankAccount().getId(), opposite,
                transaction.getAmount(),
                REVERSAL_PREFIX + transaction.getDescription());
    }
}
