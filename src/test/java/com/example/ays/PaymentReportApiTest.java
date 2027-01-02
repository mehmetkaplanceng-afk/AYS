package com.example.ays;

import com.example.ays.enums.PaymentStatus;
import com.example.ays.service.ReminderService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Sakinin nereye ödeyeceğini görmesi, ödediği aidatı seçerek bildirmesi ve hataların düzeltilmesi. */
class PaymentReportApiTest extends ApiTestSupport {

    @Autowired
    private ReminderService reminders;

    private long account;
    private String neighbour;

    @BeforeEach
    void settle() {
        account = createAccount("TR1", "100");
        neighbour = register("Komşu", "komsu@example.test");
        join("komsu@example.test", building, "6", false);
        var home = memberships.findByUserIdAndBuildingId(userId("sakin@example.test"), building).orElseThrow();
        home.setApartmentNo("5");
        memberships.save(home);
    }

    @Test
    void residentSeesOnlyTheNameAndIbanOfSharedAccounts() {
        assertThat(get("/api/bank-accounts/payment-targets", resident).body()).isEqualTo("[]");

        post("/api/bank-accounts", admin, Map.of("accountName", "Aidat hesabı", "iban", "TR2", "balance", "750",
                "currency", "TRY", "shownToResidents", true));
        post("/api/bank-accounts", admin, Map.of("accountName", "Döviz", "iban", "TR3", "balance", "750",
                "currency", "USD", "shownToResidents", true));

        Response targets = get("/api/bank-accounts/payment-targets", resident);
        assertThat(targets.<List<String>>read("$[*].iban")).containsExactly("TR2");
        assertThat(targets.<Map<String, Object>>read("$[0]")).containsOnlyKeys("id", "accountName", "iban");
        assertThat(get("/api/bank-accounts", resident).status()).isEqualTo(403);
    }

    @Test
    void reportedDuesMustBeOwnUnpaidAndMatchTheAmount() {
        long own = createDues("5", "1500");
        long other = createDues("6", "1500");

        assertThat(report(resident, "1500", other).status()).isEqualTo(404);
        assertThat(report(resident, "1000", own).status()).isEqualTo(400);
        assertThat(report(resident, "1500", own).status()).isEqualTo(201);
        assertThat(report(resident, "1500", own).status()).isEqualTo(409);

        long paid = createDues("5", "200");
        post("/api/dues/" + paid + "/pay", admin, Map.of("bankAccountId", account));
        assertThat(report(resident, "200", paid).status()).isEqualTo(409);
        assertThat(notifications.count()).isEqualTo(1);
    }

    @Test
    void sameDuesAreReportedOnceWhenSentConcurrently() {
        long own = createDues("5", "1500");

        var responses = inParallel(8, () -> report(resident, "1500", own));

        assertThat(responses).filteredOn(r -> r.status() == 201).hasSize(1);
        assertThat(notifications.count()).isEqualTo(1);
    }

    @Test
    void managerSeesWhichDuesWereReported() {
        long own = createDues("5", "1500");
        report(resident, "1500", own);

        assertThat(get("/api/notifications", admin).<List<Integer>>read("$[0].duesIds")).containsExactly((int) own);
    }

    @Test
    void onlyTheSenderCanWithdrawAndOnlyWhilePending() {
        long own = createDues("5", "1500");
        long notification = id(report(resident, "1500", own));

        assertThat(withdraw(notification, neighbour).status()).isEqualTo(404);
        assertThat(withdraw(notification, admin).status()).isEqualTo(404);
        assertThat(withdraw(notification, resident).status()).isEqualTo(204);

        long second = id(report(resident, "1500", own));
        post("/api/notifications/" + second + "/approve", admin, Map.of("bankAccountId", account, "duesIds", List.of(own)));
        assertThat(withdraw(second, resident).status()).isEqualTo(409);
    }

    @Test
    void rejectionReasonReachesTheResident() {
        long own = createDues("5", "1500");
        long notification = id(report(resident, "1500", own));

        post("/api/notifications/" + notification + "/reject", admin, Map.of("reason", " Para hesaba geçmedi "));

        assertThat(get("/api/notifications", resident).<String>read("$[0].rejectReason")).isEqualTo("Para hesaba geçmedi");
        assertThat(report(resident, "1500", own).status()).isEqualTo(201);
    }

    @Test
    void paymentCanBeCancelledOnceWithoutDeletingTheDues() {
        long own = createDues("5", "1500");
        post("/api/dues/" + own + "/pay", admin, Map.of("bankAccountId", account));
        String path = "/api/dues/" + own + "/cancel-payment";

        assertThat(post(path, resident, null).status()).isEqualTo(403);
        var responses = inParallel(6, () -> post(path, admin, null));

        assertThat(responses).filteredOn(r -> r.status() == 200).hasSize(1);
        assertThat(responses).filteredOn(r -> r.status() == 409).hasSize(5);
        assertThat(balanceOf(account)).isEqualByComparingTo("100");
        assertThat(dues.findById(own).orElseThrow().getStatus()).isEqualTo(PaymentStatus.UNPAID);
        assertThat(post("/api/dues/" + own + "/pay", admin, Map.of("bankAccountId", account)).status()).isEqualTo(200);
        assertThat(balanceOf(account)).isEqualByComparingTo("1600");
    }

    @Test
    void foreignCurrencyAccountsDoNotAcceptLiraPayments() {
        long dollars = id(post("/api/bank-accounts", admin,
                Map.of("accountName", "Döviz", "iban", "TR9", "balance", "100", "currency", "USD")));
        long own = createDues("5", "50");

        assertThat(post("/api/dues/" + own + "/pay", admin, Map.of("bankAccountId", dollars)).status()).isEqualTo(400);
        assertThat(createExpense(dollars, "10").status()).isEqualTo(400);
        assertThat(balanceOf(dollars)).isEqualByComparingTo("100");
    }

    @Test
    void reportedDuesAreNotRemindedUntilTheReportIsRejected() {
        put("/api/settings/mail", admin, mailSettings(MAIL_PASSWORD));
        var home = buildings.findById(building).orElseThrow();
        home.setRemindersEnabled(true);
        buildings.save(home);
        long own = createDues("5", "1500");
        long notification = id(report(resident, "1500", own));
        LocalDate late = LocalDate.of(2027, 1, 20);

        reminders.sendDue(late);
        assertThat(dues.findById(own).orElseThrow().getRemindedAt()).isNull();
        assertThat(reminders.sendOverdue(new com.example.ays.service.BuildingAccess(
                users.findByEmail("yonetici@example.test").orElseThrow(), home, null)).apartments()).isZero();

        post("/api/notifications/" + notification + "/reject", admin, null);
        assertThat(reminders.sendOverdue(new com.example.ays.service.BuildingAccess(
                users.findByEmail("yonetici@example.test").orElseThrow(), home, null)).apartments()).isEqualTo(1);
    }

    private Response report(String who, String amount, long duesId) {
        return post("/api/notifications", who, Map.of("amount", amount, "description", "Aidat", "duesIds", List.of(duesId)));
    }

    private Response withdraw(long notification, String who) {
        return send("DELETE", "/api/notifications/" + notification, who, null);
    }
}
