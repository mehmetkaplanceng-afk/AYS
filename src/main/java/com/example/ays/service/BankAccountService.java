package com.example.ays.service;

import com.example.ays.dto.AccountTransactionResponse;
import com.example.ays.dto.BankAccountCreateRequest;
import com.example.ays.dto.BankAccountUpdateRequest;
import com.example.ays.entity.AppUser;
import com.example.ays.entity.BankAccount;
import com.example.ays.exception.ConflictException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.BankAccountRepository;
import com.example.ays.repository.BankTransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class BankAccountService {

    private final BankAccountRepository bankAccountRepository;
    private final BankTransactionRepository bankTransactionRepository;
    private final CurrentUserService currentUserService;

    @Transactional
    public BankAccount create(BankAccountCreateRequest request, AppUser user) {
        if (bankAccountRepository.existsByIban(request.getIban())) {
            throw new ConflictException("Bu IBAN ile kayıtlı bir hesap zaten var.");
        }

        BankAccount bankAccount = BankAccount.builder()
                .accountName(request.getAccountName())
                .iban(request.getIban())
                .balance(request.getBalance())
                .currency(request.getCurrency())
                .owner(user)
                .build();
        return bankAccountRepository.save(bankAccount);
    }

    @Transactional
    public BankAccount update(Long id, BankAccountUpdateRequest request) {
        BankAccount bankAccount = findForUpdate(id);
        if (bankAccountRepository.existsByIbanAndIdNot(request.getIban(), id)) {
            throw new ConflictException("Bu IBAN ile kayıtlı bir hesap zaten var.");
        }
        bankAccount.setAccountName(request.getAccountName());
        bankAccount.setIban(request.getIban());
        return bankAccountRepository.save(bankAccount);
    }

    @Transactional
    public void delete(Long id) {
        BankAccount bankAccount = findForUpdate(id);
        if (bankTransactionRepository.existsByBankAccountId(id)) {
            throw new ConflictException("Hareket görmüş bir hesap silinemez; adını ve IBAN'ını düzenleyebilirsiniz.");
        }
        bankAccountRepository.delete(bankAccount);
    }

    @Transactional(readOnly = true)
    public List<BankAccount> findAll(AppUser user) {
        return currentUserService.isAdmin(user)
                ? bankAccountRepository.findAll()
                : bankAccountRepository.findAllByOwnerId(user.getId());
    }

    @Transactional(readOnly = true)
    public BankAccount findById(Long id, AppUser user) {
        return currentUserService.isAdmin(user)
                ? bankAccountRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Banka hesabı bulunamadı: " + id))
                : bankAccountRepository.findByIdAndOwnerId(id, user.getId()).orElseThrow(() -> new ResourceNotFoundException("Banka hesabı bulunamadı: " + id));
    }

    @Transactional(readOnly = true)
    public List<AccountTransactionResponse> findTransactions(Long id, AppUser user) {
        findById(id, user);
        return bankTransactionRepository.findAllByBankAccountIdOrderByTransactionDateDescIdDesc(id).stream()
                .map(t -> new AccountTransactionResponse(t.getId(), t.getType(), t.getAmount(), t.getDescription(),
                        t.getTransactionDate(), t.getDescription().startsWith(LedgerService.REVERSAL_PREFIX)))
                .toList();
    }

    private BankAccount findForUpdate(Long id) {
        return bankAccountRepository.findWithLockById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Banka hesabı bulunamadı: " + id));
    }
}
