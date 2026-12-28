package com.example.ays;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class AccountTransactionsApiTest extends ApiTestSupport {

    @Test
    void listsMovementsOfOneAccountNewestFirstIncludingReversals() {
        long account = createAccount("TR1", "1000");
        long other = createAccount("TR2", "1000");
        createExpense(other, "10");
        long expense = id(createExpense(account, "250.75"));
        send("DELETE", "/api/expenses/" + expense, admin, null);

        Response response = get("/api/bank-accounts/" + account + "/transactions", admin);

        assertThat(response.status()).isEqualTo(200);
        assertThat(response.<List<String>>read("$[*].type")).containsExactly("INCOME", "EXPENSE");
        assertThat(response.<List<Boolean>>read("$[*].reversal")).containsExactly(true, false);
        assertThat(response.<List<Double>>read("$[*].amount")).containsExactly(250.75, 250.75);
        assertThat(balanceOf(account)).isEqualByComparingTo("1000");
    }

    @Test
    void onlyAdminsSeeMovements() {
        String path = "/api/bank-accounts/" + createAccount("TR1", "0") + "/transactions";
        assertThat(get(path, resident).status()).isEqualTo(403);
        assertThat(get(path, null).status()).isEqualTo(401);
        assertThat(get("/api/bank-accounts/999999/transactions", admin).status()).isEqualTo(404);
    }

    @Test
    void approvalRejectsAMismatchOfOneKurus() {
        long account = createAccount("TR1", "0");
        long first = createDues("1", "33.33");
        long second = createDues("1", "66.66");
        long notification = id(post("/api/notifications", resident, Map.of("amount", "100.00", "description", "iki aidat")));

        assertThat(post("/api/notifications/" + notification + "/approve", admin,
                Map.of("bankAccountId", account, "duesIds", List.of(first, second))).status()).isEqualTo(400);
        assertThat(balanceOf(account)).isEqualByComparingTo("0");
    }
}
