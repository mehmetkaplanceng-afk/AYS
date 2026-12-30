package com.example.ays.repository;

import com.example.ays.entity.AppUser;
import com.example.ays.enums.UserRole;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    Optional<AppUser> findByEmail(String email);

    boolean existsByEmail(String email);

    List<AppUser> findByEmailIgnoreCase(String email);

    List<AppUser> findAllByOrderByFullName();

    List<AppUser> findAllByRole(UserRole role);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<AppUser> findWithLockById(Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<AppUser> findWithLockByRole(UserRole role);
}
