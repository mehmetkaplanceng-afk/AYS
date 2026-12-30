package com.example.ays.repository;

import com.example.ays.entity.ServiceRequest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ServiceRequestRepository extends JpaRepository<ServiceRequest, Long> {

    List<ServiceRequest> findAllByBuildingIdOrderByCreatedAtDesc(Long buildingId);

    List<ServiceRequest> findAllByBuildingIdAndUserIdOrderByCreatedAtDesc(Long buildingId, Long userId);

    Optional<ServiceRequest> findByIdAndBuildingId(Long id, Long buildingId);

    boolean existsByBuildingId(Long buildingId);
}
