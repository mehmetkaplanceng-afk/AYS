package com.example.ays.controller;

import com.example.ays.dto.MailSettingsRequest;
import com.example.ays.dto.RecaptchaSettingsRequest;
import com.example.ays.dto.SettingsResponse;
import com.example.ays.entity.AppUser;
import com.example.ays.service.CurrentUserService;
import com.example.ays.service.SettingsService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/settings")
@RequiredArgsConstructor
public class SettingsController {

    private final SettingsService settingsService;
    private final CurrentUserService currentUserService;

    @GetMapping
    public SettingsResponse find(@RequestHeader("Authorization") String authorization) {
        requireAdmin(authorization);
        return settingsService.describe();
    }

    @PutMapping("/mail")
    public SettingsResponse saveMail(@RequestHeader("Authorization") String authorization,
                                     @Valid @RequestBody MailSettingsRequest request) {
        return settingsService.saveMail(request, requireAdmin(authorization).getEmail());
    }

    @DeleteMapping("/mail")
    public SettingsResponse removeMail(@RequestHeader("Authorization") String authorization) {
        requireAdmin(authorization);
        return settingsService.removeMail();
    }

    @PutMapping("/recaptcha")
    public SettingsResponse saveRecaptcha(@RequestHeader("Authorization") String authorization,
                                          @Valid @RequestBody RecaptchaSettingsRequest request) {
        requireAdmin(authorization);
        return settingsService.saveRecaptcha(request);
    }

    @DeleteMapping("/recaptcha")
    public SettingsResponse removeRecaptcha(@RequestHeader("Authorization") String authorization) {
        requireAdmin(authorization);
        return settingsService.removeRecaptcha();
    }

    private AppUser requireAdmin(String authorization) {
        AppUser user = currentUserService.fromAuthorization(authorization);
        currentUserService.requireAdmin(user);
        return user;
    }
}
