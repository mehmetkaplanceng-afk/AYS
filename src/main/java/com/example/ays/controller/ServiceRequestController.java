package com.example.ays.controller;

import com.example.ays.dto.ServiceRequestCreateRequest;
import com.example.ays.dto.ServiceRequestUpdateRequest;
import com.example.ays.entity.ServiceRequest;
import com.example.ays.service.BuildingAccess;
import com.example.ays.service.ServiceRequestService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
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
@RequestMapping("/api/requests")
@RequiredArgsConstructor
public class ServiceRequestController {

    private final ServiceRequestService serviceRequestService;

    @GetMapping
    public List<ServiceRequest> findAll(BuildingAccess access) {
        return serviceRequestService.findAll(access);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ServiceRequest create(BuildingAccess access, @Valid @RequestBody ServiceRequestCreateRequest request) {
        return serviceRequestService.create(access, request);
    }

    @PutMapping("/{id}")
    public ServiceRequest update(BuildingAccess access, @PathVariable Long id,
                                 @Valid @RequestBody ServiceRequestUpdateRequest request) {
        access.requireManager();
        return serviceRequestService.update(access, id, request);
    }
}
