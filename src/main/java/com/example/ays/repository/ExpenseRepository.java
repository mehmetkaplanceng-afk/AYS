package com.example.ays.repository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import com.example.ays.entity.Building;
import com.example.ays.entity.Expense;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {

    List<Expense> findAllByBuildingId(Long buildingId);

    boolean existsByBuildingId(Long buildingId);

    @Modifying
    @Query("update Expense r set r.building = :building where r.building is null")
    int moveToBuilding(Building building);


    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Expense> findWithLockByIdAndBuildingId(Long id, Long buildingId);
}
