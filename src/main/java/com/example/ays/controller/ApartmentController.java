package com.example.ays.controller;

import com.example.ays.dto.ApartmentResponse;
import com.example.ays.dto.ApartmentsCreateRequest;
import com.example.ays.service.ApartmentService;
import com.example.ays.service.BuildingAccess;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/apartments")
@RequiredArgsConstructor
public class ApartmentController {

    private final ApartmentService apartmentService;

    @GetMapping
    public List<ApartmentResponse> findAll(BuildingAccess access) {
        return apartmentService.findAll(access);
    }

    @PostMapping
    public List<ApartmentResponse> create(BuildingAccess access, @Valid @RequestBody ApartmentsCreateRequest request) {
        access.requireManager();
        apartmentService.registerAll(access.buildingId(), request.getNames());
        return apartmentService.findAll(access);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(BuildingAccess access, @PathVariable Long id) {
        access.requireManager();
        apartmentService.delete(access, id);
    }
}
