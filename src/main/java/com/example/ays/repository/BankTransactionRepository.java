package com.example.ays.repository;

import com.example.ays.entity.BankTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BankTransactionRepository extends JpaRepository<BankTransaction, Long> {

    boolean existsByBankAccountId(Long bankAccountId);

    List<BankTransaction> findAllByBankAccountIdOrderByTransactionDateDescIdDesc(Long bankAccountId);
}
