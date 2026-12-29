package com.example.ays;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Sakin yalnızca yöneticinin atadığı dairenin aidatlarını görür. */
class ApartmentPrivacyApiTest extends ApiTestSupport {

    @Test
    void residentWithoutApartmentSeesNoDues() {
        createDues("Daire 1", "100");

        Response list = get("/api/dues", resident);

        assertThat(list.status()).isEqualTo(200);
        assertThat(list.<List<?>>read("$")).isEmpty();
    }

    @Test
    void residentSeesOnlyOwnApartment() {
        createDues("Daire 1", "100");
        createDues("Daire 11", "200");
        createDues("DAİRE 1 ", "300");
        assign(admin, "sakin@example.test", " daire 1 ");

        Response own = get("/api/dues", resident);

        assertThat(own.<List<Double>>read("$[*].amount")).containsExactlyInAnyOrder(100.0, 300.0);
        assertThat(own.body()).doesNotContain("Daire 11");
        assertThat(get("/api/dues", admin).<List<?>>read("$")).hasSize(3);
    }

    @Test
    void changingOrClearingTheApartmentTakesEffectInTheOpenSession() {
        createDues("Daire 1", "100");
        createDues("Daire 2", "200");
        assign(admin, "sakin@example.test", "Daire 1");
        assign(admin, "sakin@example.test", "Daire 2");
        assertThat(get("/api/dues", resident).<List<String>>read("$[*].apartmentNo")).containsExactly("Daire 2");
        assertThat(get("/api/users/me", resident).<String>read("$.apartmentNo")).isEqualTo("Daire 2");

        assign(admin, "sakin@example.test", "  ");

        assertThat(get("/api/dues", resident).<List<?>>read("$")).isEmpty();
    }

    @Test
    void residentCannotAssignApartments() {
        assertThat(assign(resident, "sakin@example.test", "Daire 1").status()).isEqualTo(403);
        assertThat(get("/api/users/me", resident).<Object>read("$.apartmentNo")).isNull();
    }

    @Test
    void adminHasAnApartmentAndStillSeesEverything() {
        createDues("Daire 1", "100");
        createDues("Daire 2", "200");

        assertThat(assign(admin, "yonetici@example.test", "Daire 1").<String>read("$.apartmentNo")).isEqualTo("Daire 1");

        assertThat(get("/api/dues", admin).<List<?>>read("$")).hasSize(2);
    }

    @Test
    void ownProfileNeedsASessionAndHidesThePasswordHash() {
        assertThat(get("/api/users/me", null).status()).isEqualTo(401);
        assertThat(get("/api/users/me", resident).body()).doesNotContain("passwordHash", "$2a$");
    }

    private Response assign(String token, String email, String apartmentNo) {
        long id = users.findByEmail(email).orElseThrow().getId();
        return post("/api/users/" + id + "/apartment", token, Map.of("apartmentNo", apartmentNo));
    }
}
