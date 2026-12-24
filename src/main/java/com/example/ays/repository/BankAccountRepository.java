package com.example.ays.repository;

import com.example.ays.entity.BankAccount;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;

public interface BankAccountRepository extends JpaRepository<BankAccount, Long> {

    List<BankAccount> findAllByOwnerId(Long ownerId);

    Optional<BankAccount> findByIdAndOwnerId(Long id, Long ownerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<BankAccount> findWithLockById(Long id);

    boolean existsByIban(String iban);

    boolean existsByIbanAndIdNot(String iban, Long id);
}
