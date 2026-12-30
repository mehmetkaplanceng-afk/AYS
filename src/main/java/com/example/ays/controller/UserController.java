package com.example.ays.controller;

import com.example.ays.dto.ApartmentAssignRequest;
import com.example.ays.dto.MemberResponse;
import com.example.ays.dto.PasswordResetRequest;
import com.example.ays.dto.ProfileResponse;
import com.example.ays.dto.RoleChangeRequest;
import com.example.ays.service.AuthService;
import com.example.ays.service.BuildingAccess;
import com.example.ays.service.BuildingService;
import com.example.ays.service.CurrentUserService;
import com.example.ays.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;
    private final AuthService authService;
    private final BuildingService buildingService;
    private final CurrentUserService currentUserService;

    @GetMapping
    public List<MemberResponse> findAll(BuildingAccess access) {
        access.requireManager();
        return userService.findAll(access);
    }

    /** Oturumdaki kişinin güncel bilgisi ve apartmanları; onay ve daire değişikliği tekrar giriş yapmadan görünür. */
    @GetMapping("/me")
    public ProfileResponse me(@RequestHeader("Authorization") String authorization) {
        return buildingService.profile(currentUserService.fromAuthorization(authorization));
    }

    @PostMapping("/{id}/apartment")
    public MemberResponse assignApartment(BuildingAccess access, @PathVariable Long id,
                                          @Valid @RequestBody ApartmentAssignRequest request) {
        access.requireManager();
        return userService.assignApartment(access, id, request.getApartmentNo());
    }

    @PostMapping("/{id}/approve")
    public MemberResponse approve(BuildingAccess access, @PathVariable Long id,
                                  @Valid @RequestBody ApartmentAssignRequest request) {
        access.requireManager();
        return userService.approve(access, id, request.getApartmentNo());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(BuildingAccess access, @PathVariable Long id) {
        access.requireManager();
        userService.remove(access, id);
    }

    @PostMapping("/{id}/role")
    public MemberResponse changeRole(BuildingAccess access, @PathVariable Long id,
                                     @Valid @RequestBody RoleChangeRequest request) {
        access.requireManager();
        return userService.changeRole(access, id, request.getRole());
    }

    @PostMapping("/{id}/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(BuildingAccess access, @PathVariable Long id,
                              @Valid @RequestBody PasswordResetRequest request) {
        access.requireManager();
        userService.requirePasswordReset(access, id);
        authService.resetPassword(id, request.getNewPassword());
    }
}
