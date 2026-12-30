package com.example.ays.repository;

import com.example.ays.entity.Apartment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ApartmentRepository extends JpaRepository<Apartment, Long> {

    List<Apartment> findAllByBuildingId(Long buildingId);

    Optional<Apartment> findByIdAndBuildingId(Long id, Long buildingId);
}
