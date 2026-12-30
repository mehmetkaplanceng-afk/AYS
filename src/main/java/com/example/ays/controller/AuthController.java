package com.example.ays.controller;

import com.example.ays.service.BuildingService;
import com.example.ays.config.SessionCookieFilter;
import com.example.ays.dto.AuthConfigResponse;
import com.example.ays.dto.AuthResponse;
import com.example.ays.dto.ForgotPasswordRequest;
import com.example.ays.dto.LoginRequest;
import com.example.ays.dto.PasswordChangeRequest;
import com.example.ays.dto.RegisterRequest;
import com.example.ays.dto.ResetPasswordRequest;
import com.example.ays.entity.AppUser;
import com.example.ays.service.AuthService;
import com.example.ays.service.CurrentUserService;
import com.example.ays.service.PasswordResetService;
import com.example.ays.service.SettingsService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final CurrentUserService currentUserService;
    private final PasswordResetService passwordResetService;
    private final SettingsService settingsService;
    private final BuildingService buildingService;
    private final Duration sessionMaxAge;

    public AuthController(AuthService authService,
                          CurrentUserService currentUserService,
                          PasswordResetService passwordResetService,
                          SettingsService settingsService,
                          BuildingService buildingService,
                          @Value("${ays.session.max-age}") Duration sessionMaxAge) {
        this.authService = authService;
        this.currentUserService = currentUserService;
        this.passwordResetService = passwordResetService;
        this.settingsService = settingsService;
        this.buildingService = buildingService;
        this.sessionMaxAge = sessionMaxAge;
    }

    @GetMapping("/config")
    public AuthConfigResponse config() {
        return new AuthConfigResponse(settingsService.activeRecaptchaSiteKey(), passwordResetService.isEnabled(), buildingService.options());
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest http) {
        settingsService.requireHuman(request.getRecaptchaToken());
        return withSessionCookie(HttpStatus.CREATED, authService.register(request, http.getRemoteAddr()), true, http);
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        settingsService.requireHuman(request.getRecaptchaToken());
        return withSessionCookie(HttpStatus.OK, authService.login(request, http.getRemoteAddr()), request.isRemember(), http);
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestHeader("Authorization") String authorization, HttpServletRequest http) {
        authService.logout(authorization);
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, sessionCookie("", Duration.ZERO, http))
                .build();
    }

    /** Kullanıcının diğer oturumları kapanır; bu oturum için yeni anahtar döner. */
    @PostMapping("/password")
    public ResponseEntity<AuthResponse> changePassword(@RequestHeader("Authorization") String authorization,
                                                       @Valid @RequestBody PasswordChangeRequest request,
                                                       HttpServletRequest http) {
        AppUser user = currentUserService.fromAuthorization(authorization);
        return withSessionCookie(HttpStatus.OK, authService.changePassword(user.getId(), request), request.isRemember(), http);
    }

    /** Adresin kayıtlı olup olmadığını belli etmemek için her durumda aynı yanıtı verir. */
    @PostMapping("/forgot-password")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void forgotPassword(@Valid @RequestBody ForgotPasswordRequest request, HttpServletRequest http) {
        settingsService.requireHuman(request.getRecaptchaToken());
        passwordResetService.requestReset(request.getEmail(), http.getRemoteAddr());
    }

    @PostMapping("/reset-password")
    public ResponseEntity<AuthResponse> resetPassword(@Valid @RequestBody ResetPasswordRequest request,
                                                      HttpServletRequest http) {
        AuthResponse session = passwordResetService.resetPassword(request.getToken(), request.getNewPassword());
        return withSessionCookie(HttpStatus.OK, session, true, http);
    }

    private ResponseEntity<AuthResponse> withSessionCookie(HttpStatus status, AuthResponse session, boolean remember,
                                                           HttpServletRequest http) {
        // Süresi olmayan çerezi tarayıcı kapanınca siler
        Duration maxAge = remember ? sessionMaxAge : Duration.ofSeconds(-1);
        return ResponseEntity.status(status)
                .header(HttpHeaders.SET_COOKIE, sessionCookie(session.getToken(), maxAge, http))
                .body(session);
    }

    private String sessionCookie(String token, Duration maxAge, HttpServletRequest http) {
        // HTTPS'i bir vekil sunucu sağlıyorsa isSecure() bunu göremez; tarayıcının Origin başlığı gösterir
        String origin = http.getHeader(HttpHeaders.ORIGIN);
        boolean https = http.isSecure() || (origin != null && origin.startsWith("https://"));
        return ResponseCookie.from(SessionCookieFilter.COOKIE_NAME, token)
                .path("/")
                .maxAge(maxAge)
                .httpOnly(true)
                .sameSite("Strict")
                .secure(https)
                .build().toString();
    }
}
