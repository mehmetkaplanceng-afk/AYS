package com.example.ays.repository;

import com.example.ays.entity.Announcement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AnnouncementRepository extends JpaRepository<Announcement, Long> {

    List<Announcement> findAllByBuildingIdOrderByPinnedDescCreatedAtDesc(Long buildingId);

    Optional<Announcement> findByIdAndBuildingId(Long id, Long buildingId);
}
