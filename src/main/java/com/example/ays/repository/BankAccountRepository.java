package com.example.ays.repository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import com.example.ays.entity.Building;
import com.example.ays.entity.BankAccount;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;

public interface BankAccountRepository extends JpaRepository<BankAccount, Long> {

    List<BankAccount> findAllByBuildingId(Long buildingId);

    boolean existsByBuildingId(Long buildingId);

    @Modifying
    @Query("update BankAccount r set r.building = :building where r.building is null")
    int moveToBuilding(Building building);


    Optional<BankAccount> findByIdAndBuildingId(Long id, Long buildingId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<BankAccount> findWithLockByIdAndBuildingId(Long id, Long buildingId);

    boolean existsByBuildingIdAndIban(Long buildingId, String iban);

    boolean existsByBuildingIdAndIbanAndIdNot(Long buildingId, String iban, Long id);
}
