package com.example.ays.service;

import com.example.ays.dto.AccountTransactionResponse;
import com.example.ays.dto.BankAccountCreateRequest;
import com.example.ays.dto.BankAccountUpdateRequest;
import com.example.ays.dto.PaymentTargetResponse;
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

    @Transactional
    public BankAccount create(BankAccountCreateRequest request, BuildingAccess access) {
        if (bankAccountRepository.existsByBuildingIdAndIban(access.building().getId(), request.getIban())) {
            throw new ConflictException("Bu IBAN ile kayıtlı bir hesap zaten var.");
        }

        BankAccount bankAccount = BankAccount.builder()
                .accountName(request.getAccountName())
                .iban(request.getIban())
                .balance(request.getBalance())
                .currency(request.getCurrency())
                .shownToResidents(request.isShownToResidents())
                .building(access.building())
                .owner(access.user())
                .build();
        return bankAccountRepository.save(bankAccount);
    }

    @Transactional
    public BankAccount update(BuildingAccess access, Long id, BankAccountUpdateRequest request) {
        BankAccount bankAccount = findForUpdate(access, id);
        if (bankAccountRepository.existsByBuildingIdAndIbanAndIdNot(access.building().getId(), request.getIban(), id)) {
            throw new ConflictException("Bu IBAN ile kayıtlı bir hesap zaten var.");
        }
        bankAccount.setAccountName(request.getAccountName());
        bankAccount.setIban(request.getIban());
        bankAccount.setShownToResidents(request.isShownToResidents());
        return bankAccountRepository.save(bankAccount);
    }

    @Transactional
    public void delete(BuildingAccess access, Long id) {
        BankAccount bankAccount = findForUpdate(access, id);
        if (bankTransactionRepository.existsByBankAccountId(id)) {
            throw new ConflictException("Hareket görmüş bir hesap silinemez; adını ve IBAN'ını düzenleyebilirsiniz.");
        }
        bankAccountRepository.delete(bankAccount);
    }

    @Transactional(readOnly = true)
    public List<BankAccount> findAll(BuildingAccess access) {
        return bankAccountRepository.findAllByBuildingId(access.buildingId());
    }

    /** Aidatın yatırılacağı hesaplar; aidatlar TL olduğu için döviz hesapları gösterilmez. */
    @Transactional(readOnly = true)
    public List<PaymentTargetResponse> paymentTargets(BuildingAccess access) {
        return findAll(access).stream()
                .filter(account -> account.isShownToResidents() && LedgerService.isLira(account))
                .map(account -> new PaymentTargetResponse(account.getId(), account.getAccountName(), account.getIban())).toList();
    }

    @Transactional(readOnly = true)
    public BankAccount findById(BuildingAccess access, Long id) {
        return bankAccountRepository.findByIdAndBuildingId(id, access.buildingId())
                .orElseThrow(() -> new ResourceNotFoundException("Banka hesabı bulunamadı: " + id));
    }

    @Transactional(readOnly = true)
    public List<AccountTransactionResponse> findTransactions(BuildingAccess access, Long id) {
        findById(access, id);
        return bankTransactionRepository.findAllByBankAccountIdOrderByTransactionDateDescIdDesc(id).stream()
                .map(t -> new AccountTransactionResponse(t.getId(), t.getType(), t.getAmount(), t.getDescription(),
                        t.getTransactionDate(), t.getDescription().startsWith(LedgerService.REVERSAL_PREFIX)))
                .toList();
    }

    private BankAccount findForUpdate(BuildingAccess access, Long id) {
        return bankAccountRepository.findWithLockByIdAndBuildingId(id, access.buildingId())
                .orElseThrow(() -> new ResourceNotFoundException("Banka hesabı bulunamadı: " + id));
    }
}
