package com.example.ays.controller;

import com.example.ays.dto.ApartmentAssignRequest;
import com.example.ays.dto.PasswordResetRequest;
import com.example.ays.dto.RoleChangeRequest;
import com.example.ays.entity.AppUser;
import com.example.ays.service.AuthService;
import com.example.ays.service.CurrentUserService;
import com.example.ays.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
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
    private final CurrentUserService currentUserService;

    @GetMapping
    public List<AppUser> findAll(@RequestHeader("Authorization") String authorization) {
        currentUserService.requireAdmin(currentUserService.fromAuthorization(authorization));
        return userService.findAll();
    }

    /** Oturumdaki kişinin güncel bilgisi; daire ataması tekrar giriş yapmadan görünür. */
    @GetMapping("/me")
    public AppUser me(@RequestHeader("Authorization") String authorization) {
        return currentUserService.fromAuthorization(authorization);
    }

    @PostMapping("/{id}/apartment")
    public AppUser assignApartment(@RequestHeader("Authorization") String authorization,
                                   @PathVariable Long id,
                                   @Valid @RequestBody ApartmentAssignRequest request) {
        currentUserService.requireAdmin(currentUserService.fromAuthorization(authorization));
        return userService.assignApartment(id, request.getApartmentNo());
    }

    @PostMapping("/{id}/role")
    public AppUser changeRole(@RequestHeader("Authorization") String authorization,
                              @PathVariable Long id,
                              @Valid @RequestBody RoleChangeRequest request) {
        currentUserService.requireAdmin(currentUserService.fromAuthorization(authorization));
        return userService.changeRole(id, request.getRole());
    }

    @PostMapping("/{id}/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(@RequestHeader("Authorization") String authorization,
                              @PathVariable Long id,
                              @Valid @RequestBody PasswordResetRequest request) {
        currentUserService.requireAdmin(currentUserService.fromAuthorization(authorization));
        authService.resetPassword(id, request.getNewPassword());
    }
}
