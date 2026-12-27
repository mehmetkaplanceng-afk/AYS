package com.example.ays;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Google yerine, yalnızca "gecerli" anahtarını kabul eden yerel bir sunucu kullanır. */
class RecaptchaApiTest extends ApiTestSupport {

    private static final HttpServer GOOGLE = startGoogle();
    private static volatile boolean googleDown;

    private static HttpServer startGoogle() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
            server.createContext("/", exchange -> {
                String form = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                boolean valid = form.contains("secret=gizli") && form.contains("response=gecerli");
                byte[] body = (valid ? "{\"success\":true}"
                        : "{\"success\":false,\"error-codes\":[\"invalid-input-response\"]}").getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(googleDown ? 500 : 200, body.length);
                exchange.getResponseBody().write(body);
                exchange.close();
            });
            server.start();
            return server;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @DynamicPropertySource
    static void recaptcha(DynamicPropertyRegistry registry) {
        registry.add("ays.recaptcha.verify-url", () -> "http://localhost:" + GOOGLE.getAddress().getPort() + "/");
    }

    private Response saveKeys(String secretKey, String recaptchaToken) {
        return put("/api/settings/recaptcha", admin, Map.of("recaptchaSiteKey", "acik-anahtar",
                "recaptchaSecretKey", secretKey, "recaptchaToken", recaptchaToken));
    }

    @BeforeEach
    void turnOn() {
        assertThat(saveKeys("gizli", "gecerli").status()).isEqualTo(200);
    }

    @AfterEach
    void googleIsBack() {
        googleDown = false;
    }

    private int loginWith(String recaptchaToken) {
        return post("/api/auth/login", null, Map.of("email", "sakin@example.test", "password", PASSWORD,
                "recaptchaToken", recaptchaToken)).status();
    }

    @Test
    void onlyVerifiedVisitorsCanLogIn() {
        assertThat(get("/api/auth/config", null).<String>read("$.recaptchaSiteKey")).isEqualTo("acik-anahtar");
        assertThat(loginWith("gecerli")).isEqualTo(200);
        assertThat(loginWith("sahte")).isEqualTo(400);
        assertThat(loginWith("")).isEqualTo(400);
    }

    @Test
    void registrationAndForgottenPasswordAreProtectedToo() {
        assertThat(post("/api/auth/register", null, Map.of("fullName", "Robot", "email", "robot@example.test",
                "password", PASSWORD)).status()).isEqualTo(400);
        assertThat(post("/api/auth/forgot-password", null, Map.of("email", "sakin@example.test")).status()).isEqualTo(400);
        assertThat(mailbox.messages).isEmpty();
    }

    @Test
    void keysThatDoNotWorkAreNotSaved() {
        assertThat(send("DELETE", "/api/settings/recaptcha", admin, null).status()).isEqualTo(200);
        assertThat(loginWith("")).isEqualTo(200);

        assertThat(saveKeys("yanlis", "gecerli").status()).isEqualTo(400);
        assertThat(saveKeys("gizli", "").status()).isEqualTo(400);
        assertThat(loginWith("")).as("hatalı anahtar girişi kilitlememeli").isEqualTo(200);
    }

    @Test
    void nobodyGetsInWhenTheCheckCannotBeDone() {
        googleDown = true;
        assertThat(loginWith("gecerli")).isEqualTo(503);
    }
}
