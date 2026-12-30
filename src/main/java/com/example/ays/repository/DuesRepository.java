package com.example.ays.repository;

import java.time.LocalDate;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import com.example.ays.entity.Building;
import com.example.ays.entity.Dues;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;

public interface DuesRepository extends JpaRepository<Dues, Long> {

    List<Dues> findAllByBuildingId(Long buildingId);

    boolean existsByBuildingId(Long buildingId);

    @Modifying
    @Query("update Dues d set d.remindedAt = :day where d.id in :ids")
    void markReminded(List<Long> ids, LocalDate day);

    @Modifying
    @Query("update Dues r set r.building = :building where r.building is null")
    int moveToBuilding(Building building);


    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Dues> findWithLockByIdAndBuildingId(Long id, Long buildingId);
}
