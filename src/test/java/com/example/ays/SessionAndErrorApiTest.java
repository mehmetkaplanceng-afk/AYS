package com.example.ays;

import com.example.ays.entity.AuthToken;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.time.LocalDateTime;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class SessionAndErrorApiTest extends ApiTestSupport {

    @Test
    void requestsWithoutValidSessionAreUnauthorized() {
        assertThat(get("/api/dues", null).status()).isEqualTo(401);
        assertThat(get("/api/dues", "olmayan-anahtar").status()).isEqualTo(401);
        assertThat(login("sakin@example.test", "yanlis-sifre").status()).isEqualTo(401);
        assertThat(login("kayitsiz@example.test", PASSWORD).status()).isEqualTo(401);
    }

    @Test
    void residentIsForbiddenFromAdminEndpoints() {
        assertThat(get("/api/bank-accounts", resident).status()).isEqualTo(403);
        assertThat(post("/api/dues", resident,
                Map.of("apartmentNo", "1", "amount", "10", "dueDate", "2026-12-31")).status()).isEqualTo(403);
    }

    @Test
    void logoutInvalidatesOnlyThatSession() {
        String otherSession = login("sakin@example.test", PASSWORD).read("$.token");

        assertThat(post("/api/auth/logout", resident, null).status()).isEqualTo(204);

        assertThat(get("/api/dues", resident).status()).isEqualTo(401);
        assertThat(get("/api/dues", otherSession).status()).isEqualTo(200);
    }

    @Test
    void sessionExpires() {
        AuthToken session = tokens.findAll().stream()
                .filter(token -> token.getUser().getEmail().equals("sakin@example.test")).findFirst().orElseThrow();
        assertThat(session.getToken()).as("veritabanında anahtarın kendisi durmaz").isNotEqualTo(resident);

        session.setCreatedAt(LocalDateTime.now().minusDays(6));
        tokens.save(session);
        assertThat(get("/api/dues", resident).status()).isEqualTo(200);

        session.setCreatedAt(LocalDateTime.now().minusDays(8));
        tokens.save(session);
        assertThat(get("/api/dues", resident).status()).isEqualTo(401);
    }

    @Test
    void frameworkErrorsKeepTheirStatusAndCarryAMessage() {
        Response malformedJson = send("POST", "/api/auth/login", null, "{bozuk");
        assertThat(malformedJson.status()).isEqualTo(400);
        assertThat(malformedJson.<String>read("$.message")).isNotBlank();
        assertThat(get("/api/olmayan", admin).status()).isEqualTo(404);
        assertThat(send("DELETE", "/api/dues", admin, null).status()).isEqualTo(405);
    }

    @Test
    void duplicateIbanIsAConflictAndDoesNotLeakSql() {
        createAccount("TR1", "0");

        Response duplicate = post("/api/bank-accounts", admin,
                Map.of("accountName", "Kopya", "iban", "TR1", "balance", "0", "currency", "TRY"));

        assertThat(duplicate.status()).isEqualTo(409);
        assertThat(duplicate.body()).doesNotContainIgnoringCase("insert into");
    }

    @Test
    void valuesTheDatabaseCannotStoreAreRejectedAsBadRequest() {
        assertThat(post("/api/bank-accounts", admin,
                Map.of("accountName", "Uzun", "iban", "TR2", "balance", "0", "currency", "TURKLIRASI")).status()).isEqualTo(400);
        assertThat(post("/api/notifications", resident,
                Map.of("amount", "10", "description", "a".repeat(256))).status()).isEqualTo(400);
        assertThat(post("/api/notifications", resident,
                Map.of("amount", "0.015", "description", "kuruştan küçük")).status()).isEqualTo(400);
    }

    @ParameterizedTest
    @ValueSource(strings = {"/v3/api-docs", "/%763/api-docs", "/v3;x=1/api-docs", "/swagger-ui.html", "/swagger-ui/index.html"})
    void apiDocsRequireAnAdminHoweverThePathIsWritten(String path) {
        assertThat(get(path, null).status()).isEqualTo(403);
        assertThat(get(path, resident).status()).isEqualTo(403);
    }

    @Test
    void adminCanReadApiDocs() {
        assertThat(get("/v3/api-docs", admin).status()).isEqualTo(200);
    }

    @Test
    void h2ConsoleIsClosedByDefault() {
        assertThat(get("/h2-console/", null).status()).isEqualTo(404);
    }
}
