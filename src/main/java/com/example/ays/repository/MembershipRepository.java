package com.example.ays.repository;

import com.example.ays.entity.Membership;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface MembershipRepository extends JpaRepository<Membership, Long> {

    Optional<Membership> findByUserIdAndBuildingId(Long userId, Long buildingId);

    List<Membership> findAllByUserId(Long userId);

    List<Membership> findAllByBuildingId(Long buildingId);
}
