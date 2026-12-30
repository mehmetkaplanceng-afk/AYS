package com.example.ays.service;

import com.example.ays.dto.BankTopUpRequest;
import com.example.ays.entity.BankAccount;
import com.example.ays.enums.TransactionType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class BankIntegrationService {

    private final LedgerService ledgerService;

    @Transactional
    public BankAccount topUp(BuildingAccess access, BankTopUpRequest request) {
        return ledgerService.recordTransaction(
                access.buildingId(),
                request.getBankAccountId(),
                TransactionType.INCOME,
                request.getAmount(),
                "Banka yükleme simülasyonu - " + request.getExternalBankName() + " / " + request.getSenderIban()
        ).getBankAccount();
    }
}
