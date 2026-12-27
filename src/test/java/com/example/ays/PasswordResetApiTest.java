package com.example.ays;

import com.example.ays.entity.PasswordResetToken;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

class PasswordResetApiTest extends ApiTestSupport {

    private static final String NEW_PASSWORD = "yepyeni-sifre";

    @BeforeEach
    void setUpMail() throws Exception {
        assertThat(put("/api/settings/mail", admin, mailSettings(MAIL_PASSWORD)).status()).isEqualTo(200);
        nextMail();
    }

    private Response forgot(String email) {
        return post("/api/auth/forgot-password", null, Map.of("email", email));
    }

    private Response reset(String token, String password) {
        return post("/api/auth/reset-password", null, Map.of("token", token, "newPassword", password));
    }

    private MimeMessage nextMail() throws InterruptedException {
        MimeMessage mail = mailbox.messages.poll(10, TimeUnit.SECONDS);
        assertThat(mail).as("e-posta gönderilmeli").isNotNull();
        return mail;
    }

    private String requestToken() throws Exception {
        assertThat(forgot("sakin@example.test").status()).isEqualTo(202);
        ByteArrayOutputStream content = new ByteArrayOutputStream();
        MimeMessage mail = nextMail();
        jakarta.mail.internet.MimeMultipart body = (jakarta.mail.internet.MimeMultipart) mail.getContent();
        collectText(body, content);
        Matcher link = Pattern.compile("http://ays\\.test/#sifre-yenile=([A-Za-z0-9_-]{43})").matcher(content.toString("UTF-8"));
        assertThat(link.find()).as("bağlantı ayardaki adrese gitmeli").isTrue();
        return link.group(1);
    }

    private void collectText(jakarta.mail.internet.MimeMultipart parts, ByteArrayOutputStream out) throws Exception {
        for (int i = 0; i < parts.getCount(); i++) {
            Object content = parts.getBodyPart(i).getContent();
            if (content instanceof jakarta.mail.internet.MimeMultipart nested) {
                collectText(nested, out);
            } else {
                out.write(content.toString().getBytes("UTF-8"));
            }
        }
    }

    @Test
    void linkSetsANewPasswordOnceAndClosesOldSessions() throws Exception {
        String token = requestToken();

        Response done = reset(token, NEW_PASSWORD);

        assertThat(done.status()).isEqualTo(200);
        assertThat(get("/api/dues", done.read("$.token")).status()).isEqualTo(200);
        assertThat(get("/api/dues", resident).status()).isEqualTo(401);
        assertThat(login("sakin@example.test", PASSWORD).status()).isEqualTo(401);
        assertThat(login("sakin@example.test", NEW_PASSWORD).status()).isEqualTo(200);
        assertThat(reset(token, "baska-bir-sifre").status()).isEqualTo(400);
    }

    @Test
    void simultaneousUseOfOneLinkSucceedsOnlyOnce() throws Exception {
        String token = requestToken();

        List<Response> responses = inParallel(6, () -> reset(token, NEW_PASSWORD));

        assertThat(responses).filteredOn(response -> response.status() == 200).hasSize(1);
        assertThat(responses).filteredOn(response -> response.status() == 400).hasSize(5);
    }

    @Test
    void unknownAddressGetsTheSameAnswerButNoMail() throws Exception {
        Response unknown = forgot("kayitsiz@example.test");
        Response known = forgot("SAKIN@example.test");

        assertThat(unknown.status()).isEqualTo(known.status()).isEqualTo(202);
        assertThat(unknown.body()).isEqualTo(known.body());
        // Kuyruk sıralıdır: ilk e-posta kayıtlı adresinse kayıtsız olana gönderilmemiştir
        assertThat(nextMail().getAllRecipients()[0]).hasToString("sakin@example.test");
        assertThat(mailbox.messages).isEmpty();
    }

    @Test
    void expiredReplacedAndMadeUpLinksAreRejected() throws Exception {
        String first = requestToken();
        String second = requestToken();
        assertThat(reset(first, NEW_PASSWORD).status()).isEqualTo(400);
        assertThat(reset("uydurma", NEW_PASSWORD).status()).isEqualTo(400);

        PasswordResetToken saved = resetTokens.findAll().get(0);
        assertThat(saved.getTokenHash()).isNotEqualTo(second);
        saved.setCreatedAt(LocalDateTime.now().minusMinutes(31));
        resetTokens.save(saved);
        assertThat(reset(second, NEW_PASSWORD).status()).isEqualTo(400);
        assertThat(login("sakin@example.test", PASSWORD).status()).isEqualTo(200);
    }

    @Test
    void changingThePasswordCancelsAPendingLink() throws Exception {
        String token = requestToken();
        assertThat(post("/api/auth/password", resident,
                Map.of("currentPassword", PASSWORD, "newPassword", NEW_PASSWORD)).status()).isEqualTo(200);

        assertThat(reset(token, "baska-bir-sifre").status()).isEqualTo(400);
    }

    @Test
    void shortPasswordIsRejectedAndTheLinkStaysUsable() throws Exception {
        String token = requestToken();
        assertThat(reset(token, "1234567").status()).isEqualTo(400);
        assertThat(reset(token, NEW_PASSWORD).status()).isEqualTo(200);
    }

    @Test
    void requestsForOneAddressAreLimited() {
        for (int i = 0; i < 3; i++) {
            assertThat(forgot("kayitsiz@example.test").status()).isEqualTo(202);
        }
        assertThat(forgot("Kayitsiz@example.test").status()).isEqualTo(429);
    }
}
