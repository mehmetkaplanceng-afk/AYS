package com.example.ays.controller;

import com.example.ays.dto.AccountTransactionResponse;
import com.example.ays.dto.BankAccountCreateRequest;
import com.example.ays.dto.BankAccountUpdateRequest;
import com.example.ays.dto.PaymentTargetResponse;
import com.example.ays.entity.BankAccount;
import com.example.ays.service.BankAccountService;
import com.example.ays.service.BuildingAccess;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/bank-accounts")
@RequiredArgsConstructor
public class BankAccountController {

    private final BankAccountService bankAccountService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public BankAccount create(BuildingAccess access, @Valid @RequestBody BankAccountCreateRequest request) {
        access.requireManager();
        return bankAccountService.create(request, access);
    }

    @GetMapping
    public List<BankAccount> findAll(BuildingAccess access) {
        access.requireManager();
        return bankAccountService.findAll(access);
    }

    /** Sakinlerin de görebildiği tek hesap bilgisi: ad ve IBAN. */
    @GetMapping("/payment-targets")
    public List<PaymentTargetResponse> paymentTargets(BuildingAccess access) {
        return bankAccountService.paymentTargets(access);
    }

    @GetMapping("/{id}")
    public BankAccount findById(BuildingAccess access, @PathVariable Long id) {
        access.requireManager();
        return bankAccountService.findById(access, id);
    }

    @GetMapping("/{id}/transactions")
    public List<AccountTransactionResponse> findTransactions(BuildingAccess access, @PathVariable Long id) {
        access.requireManager();
        return bankAccountService.findTransactions(access, id);
    }

    @PutMapping("/{id}")
    public BankAccount update(BuildingAccess access, @PathVariable Long id, @Valid @RequestBody BankAccountUpdateRequest request) {
        access.requireManager();
        return bankAccountService.update(access, id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(BuildingAccess access, @PathVariable Long id) {
        access.requireManager();
        bankAccountService.delete(access, id);
    }
}
