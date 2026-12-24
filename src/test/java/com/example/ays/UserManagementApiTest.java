package com.example.ays;

import com.example.ays.enums.UserRole;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class UserManagementApiTest extends ApiTestSupport {

    private static final String NEW_PASSWORD = "yeni-test-sifresi";

    @Test
    void adminCanAppointASecondAdmin() {
        assertThat(changeRole(admin, userId("sakin@example.test"), "ADMIN").status()).isEqualTo(200);

        assertThat(get("/api/dues", resident).status()).as("eski oturum kapanır").isEqualTo(401);
        String secondAdmin = login("sakin@example.test", PASSWORD).read("$.token");
        assertThat(get("/api/bank-accounts", secondAdmin).status()).isEqualTo(200);
    }

    @Test
    void lastAdminCannotBeDemoted() {
        assertThat(changeRole(admin, userId("yonetici@example.test"), "USER").status()).isEqualTo(409);

        assertThat(get("/api/bank-accounts", admin).status()).isEqualTo(200);
    }

    @Test
    void adminsDemotingEachOtherConcurrentlyLeaveOneAdmin() {
        long first = userId("yonetici@example.test");
        long second = userId("sakin@example.test");
        changeRole(admin, second, "ADMIN");
        String secondAdmin = login("sakin@example.test", PASSWORD).read("$.token");

        inParallel(List.of(
                () -> changeRole(admin, second, "USER"),
                () -> changeRole(secondAdmin, first, "USER")));

        assertThat(users.findAll()).filteredOn(user -> user.getRole() == UserRole.ADMIN).hasSize(1);
    }

    @Test
    void adminCanResetAForgottenPassword() {
        assertThat(post("/api/users/" + userId("sakin@example.test") + "/password", admin,
                Map.of("newPassword", NEW_PASSWORD)).status()).isEqualTo(204);

        assertThat(get("/api/dues", resident).status()).as("eski oturum kapanır").isEqualTo(401);
        assertThat(login("sakin@example.test", PASSWORD).status()).isEqualTo(401);
        assertThat(login("sakin@example.test", NEW_PASSWORD).status()).isEqualTo(200);
    }

    @Test
    void userCanChangeOwnPassword() {
        assertThat(changePassword("yanlis-sifre").status()).isEqualTo(400);
        assertThat(login("sakin@example.test", PASSWORD).status()).isEqualTo(200);

        Response changed = changePassword(PASSWORD);

        assertThat(changed.status()).isEqualTo(200);
        assertThat(get("/api/dues", changed.read("$.token")).status()).isEqualTo(200);
        assertThat(get("/api/dues", resident).status()).as("eski oturum kapanır").isEqualTo(401);
        assertThat(login("sakin@example.test", NEW_PASSWORD).status()).isEqualTo(200);
    }

    @Test
    void userListIsForAdminsAndDoesNotExposePasswordHashes() {
        Response list = get("/api/users", admin);

        assertThat(list.status()).isEqualTo(200);
        assertThat(list.<List<String>>read("$[*].email")).containsExactlyInAnyOrder("yonetici@example.test", "sakin@example.test");
        assertThat(list.body()).doesNotContain("passwordHash", "$2a$");
        assertThat(get("/api/users", resident).status()).isEqualTo(403);
        assertThat(changeRole(resident, userId("sakin@example.test"), "ADMIN").status()).isEqualTo(403);
    }

    private long userId(String email) {
        return users.findByEmail(email).orElseThrow().getId();
    }

    private Response changeRole(String token, long userId, String role) {
        return post("/api/users/" + userId + "/role", token, Map.of("role", role));
    }

    private Response changePassword(String currentPassword) {
        return post("/api/auth/password", resident,
                Map.of("currentPassword", currentPassword, "newPassword", NEW_PASSWORD));
    }
}
