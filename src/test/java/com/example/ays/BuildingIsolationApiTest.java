package com.example.ays;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Apartman yöneticisi ve sakinler yalnızca kendi apartmanlarının kayıtlarına ulaşabilir. */
class BuildingIsolationApiTest extends ApiTestSupport {

    private long other;
    private String otherManager;

    @BeforeEach
    void createSecondBuilding() {
        other = createBuilding("Çınar Apartmanı");
        otherManager = register("Diğer Yönetici", "diger@example.test");
        join("diger@example.test", other, "Daire 1", true);
    }

    @Test
    void listsContainOnlyTheSelectedBuilding() {
        long account = id(in(building, "POST", "/api/bank-accounts", admin, account("TR1")));
        in(building, "POST", "/api/dues", admin, dues("Daire 1"));
        in(building, "POST", "/api/expenses", admin, expense(account));
        in(building, "POST", "/api/notifications", resident, Map.of("amount", "10", "description", "x"));

        for (String path : List.of("dues", "expenses", "bank-accounts", "notifications", "apartments")) {
            assertThat(in(building, "GET", "/api/" + path, admin, null).<List<?>>read("$")).as(path).isNotEmpty();
            assertThat(in(other, "GET", "/api/" + path, admin, null).<List<?>>read("$")).as(path).isEmpty();
            assertThat(get("/api/" + path, otherManager).<List<?>>read("$")).as(path).isEmpty();
        }
    }

    @Test
    void accountNumberIsUniqueOnlyWithinABuilding() {
        assertThat(in(building, "POST", "/api/bank-accounts", admin, account("Kasa 1")).status()).isEqualTo(201);
        assertThat(in(building, "POST", "/api/bank-accounts", admin, account("Kasa 1")).status()).isEqualTo(409);
        assertThat(post("/api/bank-accounts", otherManager, account("Kasa 1")).status()).isEqualTo(201);
    }

    @Test
    void peopleCannotEnterABuildingTheyDoNotBelongTo() {
        for (String path : List.of("dues", "expenses", "bank-accounts", "notifications", "apartments", "users",
                "announcements", "requests", "documents")) {
            assertThat(in(building, "GET", "/api/" + path, otherManager, null).status()).as(path).isEqualTo(403);
            assertThat(in(other, "GET", "/api/" + path, resident, null).status()).as(path).isEqualTo(403);
        }
        assertThat(in(building, "PUT", "/api/buildings/" + building, otherManager, Map.of("name", "x")).status()).isEqualTo(403);
        assertThat(in(999999, "GET", "/api/dues", otherManager, null).status()).isEqualTo(403);
        assertThat(in(999999, "GET", "/api/dues", admin, null).status()).isEqualTo(404);
    }

    @Test
    void managerCannotTouchRecordsOfAnotherBuildingByTheirNumber() {
        long account = id(in(building, "POST", "/api/bank-accounts", admin, account("TR1")));
        long duesId = id(in(building, "POST", "/api/dues", admin, dues("Daire 1")));
        long expense = id(in(building, "POST", "/api/expenses", admin, expense(account)));
        long notification = id(in(building, "POST", "/api/notifications", resident, Map.of("amount", "10", "description", "x")));
        long ownAccount = id(post("/api/bank-accounts", otherManager, account("TR2")));

        assertThat(post("/api/dues/" + duesId + "/pay", otherManager, Map.of("bankAccountId", ownAccount)).status()).isEqualTo(404);
        assertThat(send("DELETE", "/api/dues/" + duesId, otherManager, null).status()).isEqualTo(404);
        assertThat(send("DELETE", "/api/expenses/" + expense, otherManager, null).status()).isEqualTo(404);
        assertThat(get("/api/bank-accounts/" + account + "/transactions", otherManager).status()).isEqualTo(404);
        assertThat(put("/api/bank-accounts/" + account, otherManager, Map.of("accountName", "x", "iban", "x")).status()).isEqualTo(404);
        assertThat(send("DELETE", "/api/bank-accounts/" + account, otherManager, null).status()).isEqualTo(404);
        assertThat(post("/api/notifications/" + notification + "/approve", otherManager,
                Map.of("bankAccountId", ownAccount)).status()).isEqualTo(404);
        assertThat(post("/api/notifications/" + notification + "/reject", otherManager, null).status()).isEqualTo(404);
        assertThat(balanceOf(account)).isEqualByComparingTo("990");
    }

    @Test
    void moneyCannotCrossBuildingsThroughTheAccountNumber() {
        long account = id(in(building, "POST", "/api/bank-accounts", admin, account("TR1")));
        long foreignDues = id(in(building, "POST", "/api/dues", admin, dues("Daire 1")));
        long ownAccount = id(post("/api/bank-accounts", otherManager, account("TR2")));
        long ownDues = id(post("/api/dues", otherManager, dues("Daire 1")));
        long ownNotification = id(post("/api/notifications", otherManager, Map.of("amount", "100", "description", "x")));

        assertThat(post("/api/dues/" + ownDues + "/pay", otherManager, Map.of("bankAccountId", account)).status()).isEqualTo(404);
        assertThat(post("/api/expenses", otherManager, expense(account)).status()).isEqualTo(404);
        assertThat(post("/api/bank-integrations/top-up", otherManager, Map.of("bankAccountId", account, "amount", "5",
                "externalBankName", "x", "senderIban", "x")).status()).isEqualTo(404);
        assertThat(post("/api/notifications/" + ownNotification + "/approve", otherManager,
                Map.of("bankAccountId", ownAccount, "duesIds", List.of(foreignDues))).status()).isEqualTo(404);
        assertThat(balanceOf(account)).isEqualByComparingTo("1000");
        assertThat(balanceOf(ownAccount)).isEqualByComparingTo("1000");
    }

    @Test
    void adminMustSayWhichBuildingWhenThereAreSeveral() {
        assertThat(post("/api/dues", admin, dues("Daire 1")).status()).isEqualTo(400);
        assertThat(this.dues.count()).isZero();
    }

    @Test
    void managerCannotBecomeAdminOrTakeOverOtherAccounts() {
        register("Ortak", "ortak@example.test");
        join("ortak@example.test", other, null, false);
        join("ortak@example.test", building, null, false);

        assertThat(role(otherManager, "diger@example.test", "ADMIN").status()).isEqualTo(403);
        assertThat(role(otherManager, "yonetici@example.test", "RESIDENT").status()).isEqualTo(403);
        assertThat(password(otherManager, "yonetici@example.test").status()).isEqualTo(403);
        assertThat(password(otherManager, "sakin@example.test").status()).isEqualTo(403);
        assertThat(password(otherManager, "ortak@example.test").status()).as("başka apartmanda da kaydı var").isEqualTo(403);
        assertThat(role(otherManager, "sakin@example.test", "MANAGER").status()).isEqualTo(404);
        for (String path : List.of("/api/settings", "/v3/api-docs")) {
            assertThat(get(path, otherManager).status()).as(path).isEqualTo(403);
        }
        assertThat(post("/api/buildings", otherManager, Map.of("name", "Yeni")).status()).isEqualTo(403);
        assertThat(send("DELETE", "/api/buildings/" + other, otherManager, null).status()).isEqualTo(403);
    }

    @Test
    void managerRunsTheirOwnBuilding() {
        register("Kiracı", "kiraci@example.test");
        join("kiraci@example.test", other, "Daire 2", false);

        assertThat(password(otherManager, "kiraci@example.test").status()).isEqualTo(204);
        assertThat(role(otherManager, "kiraci@example.test", "MANAGER").<String>read("$.role")).isEqualTo("MANAGER");
        assertThat(put("/api/buildings/" + other, otherManager, Map.of("name", "Çınar", "unitsPerFloor", 4)).status()).isEqualTo(200);
        assertThat(get("/api/users/me", otherManager).<List<String>>read("$.buildings[*].name")).containsExactly("Çınar");
    }

    @Test
    void newMemberSeesNothingUntilApproved() {
        Response registered = post("/api/auth/register", null, Map.of("fullName", "Yeni", "email", "yeni@example.test",
                "password", PASSWORD, "buildingId", other, "apartmentNo", "daire 7"));
        String newcomer = registered.read("$.token");
        assertThat(get("/api/apartments", newcomer).status()).isEqualTo(403);
        assertThat(get("/api/announcements", newcomer).status()).isEqualTo(403);
        assertThat(get("/api/users/me", newcomer).<Boolean>read("$.buildings[0].approved")).isFalse();
        assertThat(password(otherManager, "yeni@example.test").status()).isEqualTo(403);

        long id = userId("yeni@example.test");
        assertThat(in(building, "POST", "/api/users/" + id + "/approve", admin, Map.of("apartmentNo", "1")).status()).isEqualTo(404);
        assertThat(post("/api/users/" + id + "/approve", newcomer, Map.of("apartmentNo", "1")).status()).isEqualTo(403);
        assertThat(post("/api/users/" + id + "/approve", otherManager, Map.of("apartmentNo", "Daire 7")).status()).isEqualTo(200);
        assertThat(get("/api/apartments", newcomer).<List<String>>read("$[?(@.own == true)].name")).containsExactly("Daire 7");

        assertThat(send("DELETE", "/api/users/" + id, otherManager, null).status()).isEqualTo(204);
        assertThat(get("/api/apartments", newcomer).status()).isEqualTo(403);
        assertThat(post("/api/buildings/" + other + "/join", newcomer, Map.of("apartmentNo", "7")).status()).isEqualTo(202);
        assertThat(post("/api/buildings/" + other + "/join", newcomer, Map.of("apartmentNo", "7")).status()).isEqualTo(409);
    }

    @Test
    void registrationListShowsOnlyBuildingNames() {
        put("/api/buildings/" + other, admin, Map.of("name", "Çınar Apartmanı", "address", "Gizli Sokak 5"));

        Response config = get("/api/auth/config", null);

        assertThat(config.<List<String>>read("$.buildings[*].name")).contains("Çınar Apartmanı");
        assertThat(config.body()).doesNotContain("Gizli Sokak");
    }

    @Test
    void onlyEmptyBuildingsCanBeDeleted() {
        assertThat(send("DELETE", "/api/buildings/" + other, admin, null).status()).as("üyesi var").isEqualTo(409);
        long empty = id(post("/api/buildings", admin, Map.of("name", "Boş")));
        assertThat(post("/api/buildings", admin, Map.of("name", " BOŞ ")).status()).isEqualTo(409);
        in(empty, "POST", "/api/apartments", admin, Map.of("names", List.of("Daire 1", "daire 1", "Daire 2")));
        assertThat(in(empty, "GET", "/api/apartments", admin, null).<List<?>>read("$")).hasSize(2);
        assertThat(send("DELETE", "/api/buildings/" + empty, admin, null).status()).isEqualTo(204);
    }

    private Response role(String token, String email, String role) {
        return post("/api/users/" + userId(email) + "/role", token, Map.of("role", role));
    }

    private Response password(String token, String email) {
        return post("/api/users/" + userId(email) + "/password", token, Map.of("newPassword", "ele-gecirilen"));
    }

    private static Map<String, Object> account(String iban) {
        return Map.of("accountName", "Kasa", "iban", iban, "balance", "1000", "currency", "TRY");
    }

    private static Map<String, Object> dues(String apartmentNo) {
        return Map.of("apartmentNo", apartmentNo, "amount", "100", "dueDate", "2026-12-31");
    }

    private static Map<String, Object> expense(long account) {
        return Map.of("bankAccountId", account, "category", "Temizlik", "amount", "10",
                "expenseDate", "2026-12-01", "description", "x");
    }
}
