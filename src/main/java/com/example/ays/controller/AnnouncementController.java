package com.example.ays.controller;

import com.example.ays.dto.AnnouncementResponse;
import com.example.ays.dto.AnnouncementSaveRequest;
import com.example.ays.service.AnnouncementService;
import com.example.ays.service.BuildingAccess;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/announcements")
@RequiredArgsConstructor
public class AnnouncementController {

    private final AnnouncementService announcementService;

    @GetMapping
    public List<AnnouncementResponse> findAll(BuildingAccess access) {
        return announcementService.findAll(access);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AnnouncementResponse create(BuildingAccess access, @Valid @RequestBody AnnouncementSaveRequest request) {
        access.requireManager();
        return announcementService.create(access, request);
    }

    @PutMapping("/{id}")
    public AnnouncementResponse update(BuildingAccess access, @PathVariable Long id,
                                       @Valid @RequestBody AnnouncementSaveRequest request) {
        access.requireManager();
        return announcementService.update(access, id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(BuildingAccess access, @PathVariable Long id) {
        access.requireManager();
        announcementService.delete(access, id);
    }

    @PostMapping("/seen")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markSeen(BuildingAccess access) {
        announcementService.markSeen(access);
    }
}
