package com.example.ays;

import com.example.ays.entity.AppUser;
import com.example.ays.entity.Building;
import com.example.ays.service.BuildingUpgrade;
import com.example.ays.service.ReminderService;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

/** Toplu aidat, hatırlatma e-postaları ve tek apartmanlı sürümden geçiş. */
class DuesPlanningApiTest extends ApiTestSupport {

    @Autowired
    private ReminderService reminders;
    @Autowired
    private BuildingUpgrade buildingUpgrade;
    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void bulkDuesCoverEveryApartmentOnce() {
        post("/api/apartments", admin, Map.of("names", List.of("Daire 1", "Daire 2", "Daire 3")));
        createDues("Daire 2", "50");

        Response first = bulk(2);

        assertThat(first.<Integer>read("$.created")).isEqualTo(5);
        assertThat(first.<Integer>read("$.skipped")).isEqualTo(1);
        assertThat(bulk(2).<Integer>read("$.created")).isZero();
        assertThat(dues.count()).isEqualTo(6);
        assertThat(dues.findAll()).extracting(d -> d.getDueDate().toString()).contains("2027-01-31");
    }

    @Test
    void concurrentBulkRequestsDoNotCreateDuplicates() {
        post("/api/apartments", admin, Map.of("names", List.of("Daire 1", "Daire 2", "Daire 3")));

        inParallel(5, () -> bulk(1));

        assertThat(dues.count()).isEqualTo(3);
    }

    @Test
    void bulkDuesNeedApartmentsAndAManager() {
        assertThat(bulk(1).status()).isEqualTo(400);
        assertThat(post("/api/dues/bulk", resident, Map.of("amount", "10", "dueDate", "2026-12-31")).status()).isEqualTo(403);
        assertThat(post("/api/dues/reminders", resident, null).status()).isEqualTo(403);
    }

    @Test
    void scheduledRemindersFollowTheRulesAndStayOffByDefault() throws Exception {
        LocalDate today = LocalDate.now();
        createDuesOn("Daire 1", today.plusDays(3));
        createDuesOn("Daire 1", today.plusDays(10));
        createDuesOn("Daire 2", today.minusDays(5));
        assignResident("Daire 1");
        put("/api/settings/mail", admin, mailSettings(MAIL_PASSWORD));
        mailbox.messages.clear();

        reminders.sendDue(today);
        assertThat(mailbox.messages.poll(300, TimeUnit.MILLISECONDS)).as("apartmanda kapalı").isNull();

        put("/api/buildings/" + building, admin, Map.of("name", "Merkez", "remindersEnabled", true));
        reminders.sendDue(today);
        MimeMessage message = mailbox.messages.poll(5, TimeUnit.SECONDS);
        assertThat(message.getAllRecipients()[0].toString()).isEqualTo("sakin@example.test");
        assertThat(message.getContent().toString()).contains("Daire 1", "Toplam: 100,00 ₺").doesNotContain("Daire 2");
        waitUntilMarked("Daire 1");

        reminders.sendDue(today.plusDays(1));
        assertThat(mailbox.messages.poll(300, TimeUnit.MILLISECONDS)).as("tekrar gönderilmez").isNull();
        reminders.sendDue(today.plusDays(8));
        assertThat(mailbox.messages.poll(5, TimeUnit.SECONDS)).as("gecikince yeniden").isNotNull();
    }

    @Test
    void managerCanRemindOverdueApartments() throws Exception {
        createDuesOn("Daire 1", LocalDate.now().minusDays(2));
        createDuesOn("Daire 2", LocalDate.now().minusDays(2));
        assignResident("Daire 1");
        assertThat(post("/api/dues/reminders", admin, null).status()).as("e-posta kapalı").isEqualTo(503);
        put("/api/settings/mail", admin, mailSettings(MAIL_PASSWORD));
        mailbox.messages.clear();

        Response sent = post("/api/dues/reminders", admin, null);

        assertThat(sent.<Integer>read("$.apartments")).isEqualTo(1);
        assertThat(sent.<Integer>read("$.withoutEmail")).isEqualTo(1);
        assertThat(mailbox.messages.poll(5, TimeUnit.SECONDS)).isNotNull();
        waitUntilMarked("Daire 1");
        assertThat(post("/api/dues/reminders", admin, null).<Integer>read("$.apartments")).as("aynı gün").isZero();
    }

    @Test
    void oldRecordsMoveIntoOneBuildingWithoutLoss() {
        long account = createAccount("TR1", "1000");
        createDues("Daire 1", "100");
        createExpense(account, "10");
        post("/api/notifications", resident, Map.of("amount", "10", "description", "x"));
        AppUser user = users.findByEmail("sakin@example.test").orElseThrow();
        user.setApartmentNo("Daire 1");
        users.save(user);
        dues.findAll().forEach(d -> { d.setBuilding(null); dues.save(d); });
        expenses.findAll().forEach(e -> { e.setBuilding(null); expenses.save(e); });
        accounts.findAll().forEach(a -> { a.setBuilding(null); accounts.save(a); });
        notifications.findAll().forEach(n -> { n.setBuilding(null); notifications.save(n); });
        memberships.deleteAllInBatch();
        apartments.deleteAllInBatch();
        buildings.deleteAllInBatch();

        buildingUpgrade.afterSingletonsInstantiated();
        buildingUpgrade.afterSingletonsInstantiated();

        assertThat(buildings.findAll()).extracting(Building::getName).containsExactly("Apartmanım");
        for (String path : List.of("dues", "expenses", "bank-accounts", "notifications", "apartments")) {
            assertThat(get("/api/" + path, admin).<List<?>>read("$")).as(path).hasSize(1);
        }
        assertThat(get("/api/dues", resident).<List<?>>read("$")).as("sakin kendi dairesini görmeye devam eder").hasSize(1);
    }

    private Response bulk(int months) {
        return post("/api/dues/bulk", admin, Map.of("amount", "100", "dueDate", "2026-12-31", "months", months));
    }

    private void createDuesOn(String apartmentNo, LocalDate dueDate) {
        post("/api/dues", admin, Map.of("apartmentNo", apartmentNo, "amount", "100", "dueDate", dueDate.toString()));
    }

    private void assignResident(String apartmentNo) {
        post("/api/users/" + userId("sakin@example.test") + "/apartment", admin, Map.of("apartmentNo", apartmentNo));
    }

    private void waitUntilMarked(String apartmentNo) throws InterruptedException {
        for (int i = 0; i < 50 && dues.findAll().stream().noneMatch(d ->
                d.getApartmentNo().equals(apartmentNo) && d.getRemindedAt() != null); i++) {
            Thread.sleep(50);
        }
    }

    @Test
    void upgradeRemovesTheOldRuleThatKeptAccountNumbersUniqueEverywhere() {
        jdbc.execute("alter table bank_accounts add constraint eski_iban unique (iban)");
        buildingUpgrade.afterSingletonsInstantiated();

        long other = createBuilding("Çınar Apartmanı");
        assertThat(in(building, "POST", "/api/bank-accounts", admin, account("Kasa 1")).status()).isEqualTo(201);
        assertThat(in(other, "POST", "/api/bank-accounts", admin, account("Kasa 1")).status()).isEqualTo(201);
    }

    private static Map<String, Object> account(String iban) {
        return Map.of("accountName", "Kasa", "iban", iban, "balance", "0", "currency", "TRY");
    }
}
