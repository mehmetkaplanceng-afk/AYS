package com.example.ays.repository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import com.example.ays.entity.Building;
import com.example.ays.entity.PaymentNotification;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PaymentNotificationRepository extends JpaRepository<PaymentNotification, Long> {
    boolean existsByBuildingId(Long buildingId);

    @Modifying
    @Query("update PaymentNotification r set r.building = :building where r.building is null")
    int moveToBuilding(Building building);

    List<PaymentNotification> findAllByBuildingIdOrderByNotificationDateDesc(Long buildingId);
    List<PaymentNotification> findAllByBuildingIdAndUserIdOrderByNotificationDateDesc(Long buildingId, Long userId);

    List<PaymentNotification> findAllByBuildingIdAndStatus(Long buildingId, String status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<PaymentNotification> findWithLockByIdAndBuildingId(Long id, Long buildingId);
}
