package com.example.ays.repository;

import com.example.ays.entity.PaymentNotification;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PaymentNotificationRepository extends JpaRepository<PaymentNotification, Long> {
    List<PaymentNotification> findAllByUserId(Long userId);
    List<PaymentNotification> findAllByOrderByNotificationDateDesc();
    List<PaymentNotification> findAllByUserIdOrderByNotificationDateDesc(Long userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<PaymentNotification> findWithLockById(Long id);
}
