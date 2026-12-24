package com.example.ays;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class RecordCorrectionApiTest extends ApiTestSupport {

    @Test
    void deletingAnExpenseReturnsTheMoney() {
        long account = createAccount("TR1", "1000");
        long expense = id(createExpense(account, "250"));

        assertThat(delete("/api/expenses/" + expense, admin).status()).isEqualTo(204);

        assertThat(balanceOf(account)).isEqualByComparingTo("1000");
        assertThat(expenses.count()).isZero();
    }

    @Test
    void deletingTheSameExpenseConcurrentlyReturnsTheMoneyOnce() {
        long account = createAccount("TR1", "1000");
        long expense = id(createExpense(account, "250"));

        var responses = inParallel(10, () -> delete("/api/expenses/" + expense, admin));

        assertThat(responses).filteredOn(response -> response.status() == 204).hasSize(1);
        assertThat(balanceOf(account)).isEqualByComparingTo("1000");
    }

    @Test
    void deletingUnpaidDuesDoesNotTouchTheBalance() {
        long account = createAccount("TR1", "1000");
        long duesId = createDues("5", "1500");

        assertThat(delete("/api/dues/" + duesId, admin).status()).isEqualTo(204);

        assertThat(dues.count()).isZero();
        assertThat(balanceOf(account)).isEqualByComparingTo("1000");
    }

    @Test
    void deletingPaidDuesTakesTheMoneyBack() {
        long account = createAccount("TR1", "1000");
        long duesId = createPaidDues(account, "1500");
        assertThat(balanceOf(account)).isEqualByComparingTo("2500");

        assertThat(delete("/api/dues/" + duesId, admin).status()).isEqualTo(204);

        assertThat(balanceOf(account)).isEqualByComparingTo("1000");
    }

    @Test
    void paidDuesCannotBeDeletedWhenTheMoneyIsAlreadySpent() {
        long account = createAccount("TR1", "0");
        long duesId = createPaidDues(account, "1500");
        createExpense(account, "1000");

        assertThat(delete("/api/dues/" + duesId, admin).status()).isEqualTo(400);

        assertThat(dues.count()).isEqualTo(1);
        assertThat(balanceOf(account)).isEqualByComparingTo("500");
    }

    @Test
    void onlyUnusedAccountsCanBeDeleted() {
        long unused = createAccount("TR1", "0");
        long used = createAccount("TR2", "1000");
        createExpense(used, "10");

        assertThat(delete("/api/bank-accounts/" + unused, admin).status()).isEqualTo(204);
        assertThat(delete("/api/bank-accounts/" + used, admin).status()).isEqualTo(409);

        assertThat(accounts.existsById(unused)).isFalse();
        assertThat(accounts.existsById(used)).isTrue();
    }

    @Test
    void accountNameAndIbanCanBeCorrected() {
        long account = createAccount("TR1", "1000");
        createAccount("TR2", "0");

        assertThat(rename(account, "Ana Kasa", "TR3").status()).isEqualTo(200);
        assertThat(rename(account, "Ana Kasa", "TR2").status()).isEqualTo(409);

        Response saved = get("/api/bank-accounts/" + account, admin);
        assertThat(saved.<String>read("$.accountName")).isEqualTo("Ana Kasa");
        assertThat(saved.<String>read("$.iban")).isEqualTo("TR3");
        assertThat(balanceOf(account)).isEqualByComparingTo("1000");
    }

    @Test
    void residentCannotDeleteOrCorrectRecords() {
        long account = createAccount("TR1", "1000");
        long expense = id(createExpense(account, "10"));
        long duesId = createDues("5", "1500");

        assertThat(delete("/api/expenses/" + expense, resident).status()).isEqualTo(403);
        assertThat(delete("/api/dues/" + duesId, resident).status()).isEqualTo(403);
        assertThat(delete("/api/bank-accounts/" + account, resident).status()).isEqualTo(403);
        assertThat(send("PUT", "/api/bank-accounts/" + account, resident,
                "{\"accountName\":\"x\",\"iban\":\"x\"}").status()).isEqualTo(403);
    }

    private long createPaidDues(long account, String amount) {
        long duesId = createDues("5", amount);
        post("/api/dues/" + duesId + "/pay", admin, Map.of("bankAccountId", account));
        return duesId;
    }

    private Response rename(long account, String name, String iban) {
        return send("PUT", "/api/bank-accounts/" + account, admin,
                "{\"accountName\":\"" + name + "\",\"iban\":\"" + iban + "\"}");
    }

    private Response delete(String path, String token) {
        return send("DELETE", path, token, null);
    }
}
