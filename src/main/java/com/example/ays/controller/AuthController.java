package com.example.ays.controller;

import com.example.ays.dto.AuthResponse;
import com.example.ays.dto.LoginRequest;
import com.example.ays.dto.PasswordChangeRequest;
import com.example.ays.dto.RegisterRequest;
import com.example.ays.entity.AppUser;
import com.example.ays.service.AuthService;
import com.example.ays.service.CurrentUserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final CurrentUserService currentUserService;

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
        return authService.register(request);
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@RequestHeader("Authorization") String authorization) {
        authService.logout(authorization);
    }

    /** Kullanıcının diğer oturumları kapanır; bu oturum için yeni anahtar döner. */
    @PostMapping("/password")
    public AuthResponse changePassword(@RequestHeader("Authorization") String authorization,
                                       @Valid @RequestBody PasswordChangeRequest request) {
        AppUser user = currentUserService.fromAuthorization(authorization);
        return authService.changePassword(user.getId(), request);
    }
}
