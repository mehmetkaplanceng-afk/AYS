package com.example.ays.controller;

import com.example.ays.dto.BuildingSaveRequest;
import com.example.ays.dto.JoinRequest;
import com.example.ays.entity.Building;
import com.example.ays.service.BuildingAccess;
import com.example.ays.service.BuildingAccessService;
import com.example.ays.service.BuildingService;
import com.example.ays.service.CurrentUserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/buildings")
@RequiredArgsConstructor
public class BuildingController {

    private final BuildingService buildingService;
    private final BuildingAccessService buildingAccessService;
    private final CurrentUserService currentUserService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Building create(@RequestHeader("Authorization") String authorization, @Valid @RequestBody BuildingSaveRequest request) {
        currentUserService.requireAdmin(currentUserService.fromAuthorization(authorization));
        return buildingService.create(request);
    }

    @PutMapping("/{id}")
    public Building update(@RequestHeader("Authorization") String authorization, @PathVariable Long id,
                           @Valid @RequestBody BuildingSaveRequest request) {
        BuildingAccess access = buildingAccessService.resolve(currentUserService.fromAuthorization(authorization), id);
        access.requireManager();
        return buildingService.update(access, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@RequestHeader("Authorization") String authorization, @PathVariable Long id) {
        currentUserService.requireAdmin(currentUserService.fromAuthorization(authorization));
        buildingService.delete(id);
    }

    @PostMapping("/{id}/join")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void join(@RequestHeader("Authorization") String authorization, @PathVariable Long id,
                     @Valid @RequestBody JoinRequest request) {
        buildingService.requestToJoin(currentUserService.fromAuthorization(authorization), id, request.getApartmentNo());
    }
}
