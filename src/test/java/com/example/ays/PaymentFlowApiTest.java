package com.example.ays;

import com.example.ays.enums.PaymentStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class PaymentFlowApiTest extends ApiTestSupport {

    private long account;

    @BeforeEach
    void createAccount() {
        account = createAccount("TR1", "100");
    }

    @Test
    void approvalPaysTheSelectedDuesAndCreditsTheAccount() {
        long duesId = createDues("5", "1500");
        long notification = notifyPayment("1500");

        Response response = approve(notification, duesId);

        assertThat(response.status()).isEqualTo(200);
        assertThat(response.<String>read("$.status")).isEqualTo("Onaylandı");
        assertThat(isPaid(duesId)).isTrue();
        assertThat(balanceOf(account)).isEqualByComparingTo("1600");
    }

    @Test
    void onePaymentCanCoverSeveralDues() {
        long november = createDues("5", "1500");
        long december = createDues("5", "1750.50");
        long notification = notifyPayment("3250.50");

        assertThat(approve(notification, december, november).status()).isEqualTo(200);

        assertThat(isPaid(november)).isTrue();
        assertThat(isPaid(december)).isTrue();
        assertThat(balanceOf(account)).isEqualByComparingTo("3350.50");
    }

    @Test
    void approvalWithoutDuesIsRecordedAsGeneralIncome() {
        long duesId = createDues("5", "1500");
        long notification = notifyPayment("200");

        assertThat(approve(notification).status()).isEqualTo(200);

        assertThat(balanceOf(account)).isEqualByComparingTo("300");
        assertThat(isPaid(duesId)).isFalse();
    }

    @Test
    void approvalChangesNothingWhenAmountsDiffer() {
        long duesId = createDues("5", "1500");
        long notification = notifyPayment("1250");

        Response response = approve(notification, duesId);

        assertThat(response.status()).isEqualTo(400);
        assertThat(response.<String>read("$.message")).contains("1.500,00 ₺", "1.250,00 ₺");
        assertNothingChanged(notification, duesId);
    }

    @Test
    void approvalChangesNothingWhenTheAccountDoesNotExist() {
        long duesId = createDues("5", "1500");
        long notification = notifyPayment("1500");

        assertThat(post("/api/notifications/" + notification + "/approve", admin,
                Map.of("bankAccountId", 999999, "duesIds", List.of(duesId))).status()).isEqualTo(404);

        assertNothingChanged(notification, duesId);
    }

    @Test
    void duesThatAreAlreadyPaidCannotBePaidAgain() {
        long duesId = createDues("5", "1500");
        post("/api/dues/" + duesId + "/pay", admin, Map.of("bankAccountId", account));
        long notification = notifyPayment("1500");

        assertThat(approve(notification, duesId).status()).isEqualTo(409);

        assertThat(balanceOf(account)).isEqualByComparingTo("1600");
        assertThat(statusOf(notification)).isEqualTo("Bekliyor");
    }

    @Test
    void concurrentApprovalsCreditTheAccountOnce() {
        long notification = notifyPayment("1500");

        var responses = inParallel(10, () -> approve(notification));

        assertThat(responses).filteredOn(response -> response.status() == 200).hasSize(1);
        assertThat(responses).filteredOn(response -> response.status() == 409).hasSize(9);
        assertThat(balanceOf(account)).isEqualByComparingTo("1600");
    }

    @Test
    void rejectedNotificationDoesNotChangeTheBalanceAndIsFinal() {
        long notification = notifyPayment("1500");

        assertThat(post("/api/notifications/" + notification + "/reject", admin, null).status()).isEqualTo(200);

        assertThat(statusOf(notification)).isEqualTo("Reddedildi");
        assertThat(approve(notification).status()).isEqualTo(409);
        assertThat(balanceOf(account)).isEqualByComparingTo("100");
    }

    @Test
    void residentCannotApproveOwnPayment() {
        long notification = notifyPayment("1500");

        assertThat(post("/api/notifications/" + notification + "/approve", resident,
                Map.of("bankAccountId", account)).status()).isEqualTo(403);
        assertThat(post("/api/notifications/" + notification + "/reject", resident, null).status()).isEqualTo(403);
        assertThat(statusOf(notification)).isEqualTo("Bekliyor");
    }

    private void assertNothingChanged(long notification, long duesId) {
        assertThat(balanceOf(account)).isEqualByComparingTo("100");
        assertThat(isPaid(duesId)).isFalse();
        assertThat(statusOf(notification)).isEqualTo("Bekliyor");
        assertThat(transactions.count()).isZero();
    }

    private long notifyPayment(String amount) {
        return id(post("/api/notifications", resident, Map.of("amount", amount, "description", "Daire 5 aidatı")));
    }

    private Response approve(long notification, Long... duesIds) {
        return post("/api/notifications/" + notification + "/approve", admin,
                Map.of("bankAccountId", account, "duesIds", List.of(duesIds)));
    }

    private boolean isPaid(long duesId) {
        return dues.findById(duesId).orElseThrow().getStatus() == PaymentStatus.PAID;
    }

    private String statusOf(long notification) {
        return notifications.findById(notification).orElseThrow().getStatus();
    }
}
