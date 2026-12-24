package com.example.ays.repository;

import com.example.ays.entity.Dues;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.List;
import java.util.Optional;

public interface DuesRepository extends JpaRepository<Dues, Long> {

    List<Dues> findAllByOwnerId(Long ownerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Dues> findWithLockById(Long id);
}
