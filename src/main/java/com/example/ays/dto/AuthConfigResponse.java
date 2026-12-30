package com.example.ays.dto;

import java.util.List;

/** Giriş ekranının ihtiyaç duyduğu, herkese açık ayarlar. */
public record AuthConfigResponse(String recaptchaSiteKey, boolean passwordResetEnabled, List<BuildingOption> buildings) {
}
