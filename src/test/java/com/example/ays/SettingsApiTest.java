package com.example.ays;

import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class SettingsApiTest extends ApiTestSupport {

    private boolean resetEnabled() {
        return get("/api/auth/config", null).read("$.passwordResetEnabled");
    }

    @Test
    void onlyAdminsReachSettings() {
        assertThat(get("/api/settings", resident).status()).isEqualTo(403);
        assertThat(put("/api/settings/mail", resident, mailSettings(MAIL_PASSWORD)).status()).isEqualTo(403);
        assertThat(send("DELETE", "/api/settings/mail", resident, null).status()).isEqualTo(403);
        assertThat(send("DELETE", "/api/settings/recaptcha", resident, null).status()).isEqualTo(403);
        assertThat(get("/api/settings", null).status()).isEqualTo(401);
    }

    @Test
    void workingMailSettingsAreSavedAfterATestMailAndThePasswordIsNeverReturned() throws Exception {
        assertThat(resetEnabled()).isFalse();

        Response saved = put("/api/settings/mail", admin, mailSettings("post asif resi"));

        assertThat(saved.status()).isEqualTo(200);
        assertThat(mailbox.messages.take().getAllRecipients()[0]).hasToString("yonetici@example.test");
        assertThat(resetEnabled()).isTrue();
        assertThat(saved.body() + get("/api/settings", admin).body()).doesNotContain(MAIL_PASSWORD);
        assertThat(saved.<String>read("$.baseUrl")).isEqualTo("http://ays.test");
    }

    @Test
    void rejectedMailPasswordIsNotSaved() {
        assertThat(put("/api/settings/mail", admin, mailSettings("yanlis")).status()).isEqualTo(400);
        assertThat(resetEnabled()).isFalse();
    }

    @Test
    void savedPasswordIsKeptForTheSameAccountButNeverSentToAnotherServer() {
        put("/api/settings/mail", admin, mailSettings(MAIL_PASSWORD));
        Map<String, Object> change = new HashMap<>(mailSettings(""));
        change.put("baseUrl", "https://yeni.test");
        assertThat(put("/api/settings/mail", admin, change).<String>read("$.baseUrl")).isEqualTo("https://yeni.test");

        change.put("mailHost", "smtp.kotu.test");
        assertThat(put("/api/settings/mail", admin, change).status()).isEqualTo(400);
        assertThat(get("/api/settings", admin).<String>read("$.mailHost")).isEqualTo("smtp.gmail.com");
    }

    @Test
    void addressForTheLinkMustBeAWebAddress() {
        Map<String, Object> request = new HashMap<>(mailSettings(MAIL_PASSWORD));
        request.put("baseUrl", "javascript:alert(1)");
        assertThat(put("/api/settings/mail", admin, request).status()).isEqualTo(400);
    }

    @Test
    void removedMailSettingsTurnTheFeatureOff() {
        put("/api/settings/mail", admin, mailSettings(MAIL_PASSWORD));
        assertThat(send("DELETE", "/api/settings/mail", admin, null).status()).isEqualTo(200);
        assertThat(resetEnabled()).isFalse();
        assertThat(post("/api/auth/forgot-password", null, Map.of("email", "sakin@example.test")).status()).isEqualTo(503);
    }
}
