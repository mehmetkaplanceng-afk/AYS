package com.example.ays;

import com.example.ays.service.ReminderService;
import com.example.ays.service.TestPhone;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

/** Telefona yalnızca ilgili kişinin bildirimi gider. */
class PushApiTest extends ApiTestSupport {

    private final TestPhone managerPhone = new TestPhone("https://fcm.googleapis.com/fcm/send/yonetici");
    private final TestPhone residentPhone = new TestPhone("https://web.push.apple.com/sakin");

    @Autowired
    private ReminderService reminders;

    @Test
    void announcementReachesResidentsOfThatBuildingOnly() throws Exception {
        long other = createBuilding("Çınar Apartmanı");
        String outsider = register("Dışarıdan", "disaridan@example.test");
        join("disaridan@example.test", other, "Daire 1", false);
        TestPhone outsiderPhone = new TestPhone("https://fcm.googleapis.com/fcm/send/disaridan");
        subscribe(outsider, outsiderPhone);
        subscribe(resident, residentPhone);
        subscribe(admin, managerPhone);

        in(building, "POST", "/api/announcements", admin, Map.of("title", "Su kesintisi", "body", "Yarın 10.00"));

        assertThat(received()).singleElement().satisfies(push -> {
            assertThat(push.endpoint().toString()).isEqualTo(residentPhone.endpoint());
            assertThat(push.authorization()).startsWith("vapid t=");
            assertThat(residentPhone.open(push.body())).contains("Su kesintisi", "Yarın 10.00", "/?bina=" + building + "#duyurular");
        });
    }

    @Test
    void paymentAndRequestEventsReachTheOtherSide() throws Exception {
        subscribe(resident, residentPhone);
        subscribe(admin, managerPhone);

        long payment = id(post("/api/notifications", resident, Map.of("amount", "1250", "description", "Aralık")));
        assertThat(managerPhone.open(only().body())).contains("Yeni ödeme bildirimi", "1.250,00");
        post("/api/notifications/" + payment + "/reject", admin, null);
        assertThat(residentPhone.open(only().body())).contains("reddedildi");

        long request = id(post("/api/requests", resident, Map.of("title", "Asansör", "description", "Çalışmıyor")));
        assertThat(managerPhone.open(only().body())).contains("Yeni talep: Asansör");
        put("/api/requests/" + request, admin, Map.of("status", "DONE"));
        assertThat(residentPhone.open(only().body())).contains("Asansör: çözüldü.");
    }

    @Test
    void joinRequestAndApprovalAreAnnounced() throws Exception {
        subscribe(admin, managerPhone);
        String member = post("/api/auth/register", null, Map.of("fullName", "Yeni Sakin", "email", "yeni@example.test",
                "password", PASSWORD, "buildingId", building, "apartmentNo", "7")).read("$.token");
        assertThat(managerPhone.open(only().body())).contains("Yeni katılma isteği", "Yeni Sakin");

        subscribe(member, residentPhone);
        in(building, "POST", "/api/users/" + userId("yeni@example.test") + "/approve", admin, Map.of("apartmentNo", "Daire 7"));
        assertThat(residentPhone.open(only().body())).contains("Kaydınız onaylandı");
    }

    @Test
    void remindersWorkWithoutEmailAndHideTheAmount() throws Exception {
        LocalDate today = LocalDate.now();
        post("/api/users/" + userId("sakin@example.test") + "/apartment", admin, Map.of("apartmentNo", "Daire 1"));
        post("/api/dues", admin, Map.of("apartmentNo", "Daire 1", "amount", "777", "dueDate", today.minusDays(4).toString()));
        assertThat(post("/api/dues/reminders", admin, null).status()).as("ulaşılabilecek kimse yok").isEqualTo(503);
        subscribe(resident, residentPhone);
        put("/api/buildings/" + building, admin, Map.of("name", "Merkez", "remindersEnabled", true));

        reminders.sendDue(today);
        assertThat(residentPhone.open(only().body())).contains("Aidat hatırlatması").doesNotContain("777");
        reminders.sendDue(today.plusDays(1));
        assertThat(received()).as("her gün yinelenmez").isEmpty();
    }

    @Test
    void deviceIsForgottenWhenRemovedOrPasswordChanges() throws Exception {
        subscribe(resident, residentPhone);
        phones.answer = 410;
        in(building, "POST", "/api/announcements", admin, Map.of("title", "a", "body", "b"));
        only();
        for (int i = 0; i < 50 && pushSubscriptions.count() > 0; i++) {
            Thread.sleep(50);
        }
        assertThat(pushSubscriptions.count()).isZero();

        subscribe(resident, residentPhone);
        assertThat(in(building, "DELETE", "/api/push/subscriptions", admin, Map.of("endpoint", residentPhone.endpoint())).status()).isEqualTo(204);
        assertThat(pushSubscriptions.count()).as("başkasının cihazı silinemez").isOne();
        post("/api/auth/password", resident, Map.of("currentPassword", PASSWORD, "newPassword", "yeni-sifre-123"));
        assertThat(pushSubscriptions.count()).isZero();
    }

    @Test
    void testNotificationGoesOnlyToTheSender() throws Exception {
        subscribe(resident, residentPhone);
        subscribe(admin, managerPhone);
        assertThat(in(building, "POST", "/api/push/test", resident, null).status()).isEqualTo(204);
        assertThat(residentPhone.open(only().body())).contains("Bildirimler çalışıyor");
        for (int i = 0; i < 4; i++) {
            in(building, "POST", "/api/push/test", resident, null);
        }
        assertThat(in(building, "POST", "/api/push/test", resident, null).status()).isEqualTo(429);
    }

    @Test
    void sharedPhoneFollowsTheLastPerson() {
        subscribe(resident, residentPhone);
        subscribe(admin, residentPhone);
        assertThat(pushSubscriptions.findAll()).singleElement()
                .satisfies(s -> assertThat(s.getUser().getId()).isEqualTo(userId("yonetici@example.test")));
    }

    @Test
    void onlyKnownPushServersAreAccepted() {
        assertThat(get("/api/push/key", null).status()).isEqualTo(401);
        assertThat(get("/api/push/key", resident).<String>read("$.publicKey")).hasSize(87)
                .isEqualTo(get("/api/push/key", admin).read("$.publicKey"));
        for (String endpoint : List.of("http://fcm.googleapis.com/x", "https://localhost/x", "https://192.168.1.1/x",
                "https://fcm.googleapis.com.evil.test/x", "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/x", "x y")) {
            assertThat(post("/api/push/subscriptions", resident, new TestPhone(endpoint).subscription()).status()).as(endpoint).isEqualTo(400);
        }
        assertThat(post("/api/push/subscriptions", resident, Map.of("endpoint", residentPhone.endpoint(),
                "keys", Map.of("p256dh", "AAAA", "auth", "AAAA"))).status()).isEqualTo(400);
    }

    private void subscribe(String token, TestPhone phone) {
        assertThat(post("/api/push/subscriptions", token, phone.subscription()).status()).isEqualTo(204);
    }

    private Phones.Push only() throws InterruptedException {
        List<Phones.Push> pushes = received();
        assertThat(pushes).hasSize(1);
        return pushes.get(0);
    }

    private List<Phones.Push> received() throws InterruptedException {
        List<Phones.Push> pushes = new ArrayList<>();
        Phones.Push push = phones.pushes.poll(1, TimeUnit.SECONDS);
        while (push != null) {
            pushes.add(push);
            push = phones.pushes.poll(300, TimeUnit.MILLISECONDS);
        }
        return pushes;
    }
}
