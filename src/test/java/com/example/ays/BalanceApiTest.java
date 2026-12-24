package com.example.ays;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class BalanceApiTest extends ApiTestSupport {

    @Test
    void expenseReducesBalanceAndIsListed() {
        long account = createAccount("TR1", "1000");

        assertThat(createExpense(account, "150.50").status()).isEqualTo(201);

        assertThat(balanceOf(account)).isEqualByComparingTo("849.50");
        Response list = get("/api/expenses", resident);
        assertThat(list.status()).isEqualTo(200);
        assertThat(list.<Double>read("$[0].amount")).isEqualTo(150.5);
    }

    @Test
    void expenseLargerThanBalanceIsRejected() {
        long account = createAccount("TR1", "100");

        assertThat(createExpense(account, "100.01").status()).isEqualTo(400);

        assertThat(balanceOf(account)).isEqualByComparingTo("100");
        assertThat(expenses.count()).isZero();
    }

    @Test
    void paidDuesAreAddedToBalanceAndListed() {
        long account = createAccount("TR1", "0");
        long duesId = createDues("5", "1500");

        assertThat(post("/api/dues/" + duesId + "/pay", admin, Map.of("bankAccountId", account)).status()).isEqualTo(200);

        assertThat(balanceOf(account)).isEqualByComparingTo("1500");
        Response list = get("/api/dues", resident);
        assertThat(list.status()).isEqualTo(200);
        assertThat(list.<String>read("$[0].status")).isEqualTo("PAID");
    }

    @Test
    void concurrentTopUpsAreNotLost() {
        long account = createAccount("TR1", "0");

        var responses = inParallel(50, () -> post("/api/bank-integrations/top-up", admin,
                Map.of("bankAccountId", account, "amount", "1", "externalBankName", "Banka", "senderIban", "TR9")));

        assertThat(responses).allMatch(response -> response.status() == 200);
        assertThat(balanceOf(account)).isEqualByComparingTo("50");
    }

    @Test
    void payingTheSameDuesConcurrentlyCreditsItOnce() {
        long account = createAccount("TR1", "0");
        long duesId = createDues("5", "1500");

        inParallel(10, () -> post("/api/dues/" + duesId + "/pay", admin, Map.of("bankAccountId", account)));

        assertThat(balanceOf(account)).isEqualByComparingTo("1500");
        assertThat(transactions.count()).isEqualTo(1);
    }
}
