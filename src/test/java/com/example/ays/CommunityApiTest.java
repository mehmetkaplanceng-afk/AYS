package com.example.ays;

import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

/** Duyurular, arıza ve talepler, belgeler. */
class CommunityApiTest extends ApiTestSupport {

    @Test
    void announcementIsUnreadUntilTheResidentOpensIt() {
        assertThat(announce(resident, false).status()).isEqualTo(403);
        long id = id(announce(admin, false));

        assertThat(get("/api/announcements", resident).<Boolean>read("$[0].unread")).isTrue();
        assertThat(post("/api/announcements/seen", resident, null).status()).isEqualTo(204);
        assertThat(get("/api/announcements", resident).<Boolean>read("$[0].unread")).isFalse();

        assertThat(put("/api/announcements/" + id, admin, Map.of("title", "Yeni", "body", "Metin", "pinned", true)).status()).isEqualTo(200);
        assertThat(send("DELETE", "/api/announcements/" + id, resident, null).status()).isEqualTo(403);
        assertThat(send("DELETE", "/api/announcements/" + id, admin, null).status()).isEqualTo(204);
    }

    @Test
    void announcementCanBeSentByEmailToTheBuildingOnly() throws Exception {
        long other = createBuilding("Diğer");
        register("Komşu", "komsu@example.test");
        join("komsu@example.test", other, null, false);
        assertThat(in(building, "POST", "/api/announcements", admin, announcement(true)).status()).as("e-posta kapalı").isEqualTo(503);
        put("/api/settings/mail", admin, mailSettings(MAIL_PASSWORD));
        mailbox.messages.clear();

        assertThat(in(building, "POST", "/api/announcements", admin, announcement(true)).status()).isEqualTo(201);

        MimeMessage message = mailbox.messages.poll(5, TimeUnit.SECONDS);
        assertThat(message.getAllRecipients()[0].toString()).isEqualTo("sakin@example.test");
        assertThat(mailbox.messages.poll(300, TimeUnit.MILLISECONDS)).isNull();
    }

    @Test
    void residentSeesOnlyOwnRequestsAndCannotCloseThem() {
        String neighbour = register("Komşu", "komsu@example.test");
        join("komsu@example.test", building, "Daire 9", false);
        long id = id(post("/api/requests", resident, Map.of("title", "Asansör", "description", "Çalışmıyor")));

        assertThat(get("/api/requests", neighbour).<List<?>>read("$")).isEmpty();
        assertThat(get("/api/requests", admin).<List<?>>read("$")).hasSize(1);
        assertThat(update(resident, id).status()).isEqualTo(403);
        assertThat(update(admin, id).status()).isEqualTo(200);
        assertThat(get("/api/requests", resident).<String>read("$[0].reply")).isEqualTo("Servis çağrıldı");
    }

    @Test
    void hiddenDocumentIsInvisibleToResidents() {
        long open = id(upload(admin, "karar.pdf", "içerik", true));
        long hidden = id(upload(admin, "sozlesme.pdf", "gizli", false));

        assertThat(get("/api/documents", resident).<List<Number>>read("$[*].id")).hasSize(1);
        assertThat(get("/api/documents/" + hidden + "/file", resident).status()).isEqualTo(404);
        Response file = get("/api/documents/" + open + "/file", resident);
        assertThat(file.body()).isEqualTo("içerik");
        assertThat(file.headers().firstValue("Content-Disposition").orElseThrow()).startsWith("attachment");
        assertThat(file.headers().firstValue("Content-Type")).contains("application/octet-stream");

        assertThat(put("/api/documents/" + hidden, admin,
                Map.of("title", "Sözleşme", "category", "Sözleşme", "visibleToResidents", true)).status()).isEqualTo(200);
        assertThat(get("/api/documents/" + hidden + "/file", resident).status()).isEqualTo(200);
        assertThat(send("DELETE", "/api/documents/" + open, admin, null).status()).isEqualTo(204);
        assertThat(documentContents.count()).isEqualTo(1);
    }

    @Test
    void uploadsAreRestricted() {
        assertThat(upload(resident, "karar.pdf", "x", true).status()).isEqualTo(403);
        assertThat(upload(admin, "sayfa.html", "<script>", true).status()).isEqualTo(400);
        assertThat(upload(admin, "bos.pdf", "", true).status()).isEqualTo(400);
        assertThat(upload(admin, "buyuk.pdf", "a".repeat(10_500_000), true).status()).isEqualTo(413);
        assertThat(documents.count()).isZero();
    }

    private Response announce(String token, boolean email) {
        return post("/api/announcements", token, announcement(email));
    }

    private static Map<String, Object> announcement(boolean email) {
        return Map.of("title", "Su kesintisi", "body", "Yarın 10-12 arası", "sendEmail", email);
    }

    private Response update(String token, long id) {
        return put("/api/requests/" + id, token, Map.of("status", "IN_PROGRESS", "reply", "Servis çağrıldı"));
    }

    private Response upload(String token, String fileName, String content, boolean visible) {
        String boundary = "sinir";
        String body = part(boundary, "title", "Belge") + part(boundary, "category", "Karar")
                + part(boundary, "visibleToResidents", String.valueOf(visible))
                + "--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"" + fileName + "\"\r\n\r\n"
                + content + "\r\n--" + boundary + "--\r\n";
        return sendBody("POST", "/api/documents", body, "multipart/form-data; boundary=" + boundary,
                Map.of("Authorization", "Bearer " + token));
    }

    private static String part(String boundary, String name, String value) {
        return "--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + name + "\"\r\n\r\n" + value + "\r\n";
    }
}
