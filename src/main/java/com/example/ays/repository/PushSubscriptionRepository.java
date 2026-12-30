package com.example.ays.repository;

import com.example.ays.entity.PushSubscription;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PushSubscriptionRepository extends JpaRepository<PushSubscription, Long> {

    Optional<PushSubscription> findByEndpoint(String endpoint);

    List<PushSubscription> findAllByUserIdOrderByIdDesc(Long userId);

    List<PushSubscription> findAllByUserIdIn(Collection<Long> userIds);

    boolean existsByUserId(Long userId);

    @Transactional
    @Modifying
    @Query("delete from PushSubscription s where s.endpoint = :endpoint and s.user.id = :userId")
    void deleteOfUser(String endpoint, Long userId);

    @Transactional
    @Modifying
    @Query("delete from PushSubscription s where s.endpoint = :endpoint")
    void deleteEndpoint(String endpoint);

    @Transactional
    @Modifying
    @Query("delete from PushSubscription s where s.user.id = :userId")
    void deleteAllOfUser(Long userId);
}
