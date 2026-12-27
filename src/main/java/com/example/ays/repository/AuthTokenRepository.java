package com.example.ays.repository;

import com.example.ays.entity.AuthToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDateTime;
import java.util.Optional;

public interface AuthTokenRepository extends JpaRepository<AuthToken, Long> {

    Optional<AuthToken> findByToken(String token);

    void deleteByToken(String token);

    void deleteByUserId(Long userId);

    @Modifying
    @Query("delete from AuthToken t where t.createdAt < :time")
    void deleteCreatedBefore(LocalDateTime time);
}
