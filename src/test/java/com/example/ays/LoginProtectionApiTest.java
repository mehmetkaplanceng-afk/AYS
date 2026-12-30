package com.example.ays;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class LoginProtectionApiTest extends ApiTestSupport {

    private static final String DUES = "{\"apartmentNo\":\"1\",\"amount\":10,\"dueDate\":\"2026-12-31\"}";

    @Test
    void repeatedWrongPasswordsBlockThatAccountOnly() {
        List<Response> attempts = inParallel(8, () -> login("sakin@example.test", "yanlis-sifre"));
        assertThat(attempts).filteredOn(response -> response.status() == 401).hasSize(5);

        Response blocked = login("sakin@example.test", PASSWORD);
        assertThat(blocked.status()).isEqualTo(429);
        assertThat(blocked.headers().firstValueAsLong("Retry-After").orElseThrow()).isBetween(1L, 901L);
        assertThat(login("yonetici@example.test", PASSWORD).status()).isEqualTo(200);
    }

    @Test
    void successfulLoginsAreNotLimited() {
        for (int i = 0; i < 35; i++) {
            assertThat(login("sakin@example.test", PASSWORD).status()).isEqualTo(200);
        }
    }

    @Test
    void guessingTheCurrentPasswordIsLimited() {
        Map<String, String> wrong = Map.of("currentPassword", "yanlis-sifre", "newPassword", "yepyeni-sifre");
        for (int i = 0; i < 5; i++) {
            assertThat(post("/api/auth/password", resident, wrong).status()).isEqualTo(400);
        }
        assertThat(post("/api/auth/password", resident, wrong).status()).isEqualTo(429);
    }

    @Test
    void addressDifferingOnlyInCaseIsTheSameAccount() {
        assertThat(login("Sakin@Example.test", PASSWORD).status()).isEqualTo(200);
        assertThat(post("/api/auth/register", null, Map.of("fullName", "Kopya", "email", "SAKIN@example.test",
                "password", PASSWORD)).status()).isEqualTo(409);
    }

    @Test
    void sessionCookieIsHiddenFromScriptsAndClearedOnLogout() {
        String cookie = login("sakin@example.test", PASSWORD).headers().firstValue("Set-Cookie").orElseThrow();
        assertThat(cookie).contains("HttpOnly", "SameSite=Strict", "Path=/");

        String pair = cookie.substring(0, cookie.indexOf(';'));
        assertThat(sendWithHeaders("GET", "/api/dues", null, Map.of("Cookie", pair)).status()).isEqualTo(200);

        Response logout = sendWithHeaders("POST", "/api/auth/logout", null, Map.of("Cookie", pair));
        assertThat(logout.status()).isEqualTo(204);
        assertThat(logout.headers().firstValue("Set-Cookie").orElseThrow()).contains("Max-Age=0");
        assertThat(sendWithHeaders("GET", "/api/dues", null, Map.of("Cookie", pair)).status()).isEqualTo(401);
    }

    @Test
    void sessionEndsWithTheBrowserUnlessRemembered() {
        Map<String, Object> login = Map.of("email", "sakin@example.test", "password", PASSWORD, "remember", false);
        Response forgotten = post("/api/auth/login", null, login);
        assertThat(forgotten.headers().firstValue("Set-Cookie").orElseThrow()).contains("HttpOnly")
                .doesNotContain("Max-Age", "Expires");
        assertThat(login("sakin@example.test", PASSWORD).headers().firstValue("Set-Cookie").orElseThrow())
                .contains("Max-Age=604800");

        Response changed = post("/api/auth/password", resident,
                Map.of("currentPassword", PASSWORD, "newPassword", "yepyeni-sifre", "remember", false));
        assertThat(changed.status()).isEqualTo(200);
        assertThat(changed.headers().firstValue("Set-Cookie").orElseThrow()).doesNotContain("Max-Age");
    }

    @Test
    void otherSitesCannotActWithTheCookie() {
        String cookie = "ays_token=" + admin;
        assertThat(sendWithHeaders("POST", "/api/dues", DUES,
                Map.of("Cookie", cookie, "Sec-Fetch-Site", "same-site")).status()).isEqualTo(401);
        assertThat(sendWithHeaders("POST", "/api/dues", DUES,
                Map.of("Cookie", cookie, "Origin", "http://kotu.example")).status()).isEqualTo(401);
        assertThat(sendWithHeaders("POST", "/api/dues", DUES,
                Map.of("Cookie", cookie, "Origin", "null")).status()).isEqualTo(401);
        assertThat(dues.count()).isZero();

        assertThat(sendWithHeaders("POST", "/api/dues", DUES,
                Map.of("Cookie", cookie, "Sec-Fetch-Site", "same-origin")).status()).isEqualTo(201);
    }

    @Test
    void pagesCarrySecurityHeaders() {
        Response page = get("/index.html", null);
        assertThat(page.headers().firstValue("Content-Security-Policy").orElseThrow())
                .contains("script-src 'self' https://www.google.com/recaptcha/", "frame-ancestors 'none'");
        assertThat(page.headers().firstValue("X-Content-Type-Options")).contains("nosniff");
        assertThat(get("/api/dues", resident).headers().firstValue("Cache-Control")).contains("no-store");
    }

    @Test
    void robotCheckIsOffWithoutKeys() {
        assertThat(get("/api/auth/config", null).<Object>read("$.recaptchaSiteKey")).isNull();
    }
}
