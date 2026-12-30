package com.example.ays.repository;

import com.example.ays.entity.Building;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;

public interface BuildingRepository extends JpaRepository<Building, Long> {

    List<Building> findAllByOrderByName();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Building> findWithLockById(Long id);
}
