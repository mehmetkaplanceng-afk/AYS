package com.example.ays.service;

import com.example.ays.dto.ExpenseCreateRequest;
import com.example.ays.entity.AppUser;
import com.example.ays.entity.BankTransaction;
import com.example.ays.entity.Expense;
import com.example.ays.enums.TransactionType;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.ExpenseRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class ExpenseService {

    private final ExpenseRepository expenseRepository;
    private final LedgerService ledgerService;

    @Transactional(readOnly = true)
    public List<Expense> findAll(AppUser user) {
        return expenseRepository.findAll();
    }

    @Transactional
    public Expense createExpense(ExpenseCreateRequest request, AppUser user) {
        BankTransaction transaction = ledgerService.recordTransaction(
                request.getBankAccountId(), TransactionType.EXPENSE, request.getAmount(), request.getDescription());

        return expenseRepository.save(Expense.builder()
                .category(request.getCategory())
                .amount(request.getAmount())
                .expenseDate(request.getExpenseDate())
                .description(request.getDescription())
                .bankTransaction(transaction)
                .owner(user)
                .build());
    }

    /** Gider silinince tutarı hesaba geri eklenir. */
    @Transactional
    public void delete(Long id) {
        Expense expense = expenseRepository.findWithLockById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Gider bulunamadı: " + id));
        ledgerService.reverse(expense.getBankTransaction());
        expenseRepository.delete(expense);
    }
}
