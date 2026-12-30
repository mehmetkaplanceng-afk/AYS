package com.example.ays.repository;

import com.example.ays.entity.BuildingDocument;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BuildingDocumentRepository extends JpaRepository<BuildingDocument, Long> {

    List<BuildingDocument> findAllByBuildingIdOrderByUploadedAtDesc(Long buildingId);

    Optional<BuildingDocument> findByIdAndBuildingId(Long id, Long buildingId);

    boolean existsByBuildingId(Long buildingId);
}
