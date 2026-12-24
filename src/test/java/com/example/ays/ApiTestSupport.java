package com.example.ays;

import com.example.ays.repository.AppUserRepository;
import com.example.ays.repository.AuthTokenRepository;
import com.example.ays.repository.BankAccountRepository;
import com.example.ays.repository.BankTransactionRepository;
import com.example.ays.repository.DuesRepository;
import com.example.ays.repository.ExpenseRepository;
import com.example.ays.repository.PaymentNotificationRepository;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Supplier;

/**
 * Uygulamayı rastgele bir portta ve bellek içi veritabanıyla çalıştırır; gerçek data/ klasörüne dokunmaz.
 * Her testten önce veriler silinir, bir yönetici ve bir sakin kaydedilir.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:ays-test;DB_CLOSE_DELAY=-1")
abstract class ApiTestSupport {

    static final String PASSWORD = "test-sifresi";

    private static final HttpClient HTTP = HttpClient.newHttpClient();

    record Response(int status, String body) {
        <T> T read(String jsonPath) {
            return JsonPath.read(body, jsonPath);
        }
    }

    @LocalServerPort
    private int port;
    @Autowired
    private JsonMapper jsonMapper;
    @Autowired
    AppUserRepository users;
    @Autowired
    AuthTokenRepository tokens;
    @Autowired
    BankAccountRepository accounts;
    @Autowired
    BankTransactionRepository transactions;
    @Autowired
    DuesRepository dues;
    @Autowired
    ExpenseRepository expenses;
    @Autowired
    PaymentNotificationRepository notifications;

    /** Oturum anahtarları. */
    String admin;
    String resident;

    @BeforeEach
    void resetData() {
        notifications.deleteAllInBatch();
        expenses.deleteAllInBatch();
        dues.deleteAllInBatch();
        transactions.deleteAllInBatch();
        accounts.deleteAllInBatch();
        tokens.deleteAllInBatch();
        users.deleteAllInBatch();
        admin = register("Yönetici", "yonetici@example.test");
        resident = register("Sakin", "sakin@example.test");
    }

    String register(String fullName, String email) {
        return post("/api/auth/register", null,
                Map.of("fullName", fullName, "email", email, "password", PASSWORD)).read("$.token");
    }

    Response login(String email, String password) {
        return post("/api/auth/login", null, Map.of("email", email, "password", password));
    }

    long createAccount(String iban, String balance) {
        return id(post("/api/bank-accounts", admin,
                Map.of("accountName", "Kasa " + iban, "iban", iban, "balance", balance, "currency", "TRY")));
    }

    long createDues(String apartmentNo, String amount) {
        return id(post("/api/dues", admin, Map.of("apartmentNo", apartmentNo, "amount", amount, "dueDate", "2026-12-31")));
    }

    Response createExpense(long accountId, String amount) {
        return post("/api/expenses", admin, Map.of("bankAccountId", accountId, "category", "Temizlik",
                "amount", amount, "expenseDate", "2026-12-01", "description", "Aralık temizliği"));
    }

    BigDecimal balanceOf(long accountId) {
        return accounts.findById(accountId).orElseThrow().getBalance();
    }

    static long id(Response response) {
        return response.<Number>read("$.id").longValue();
    }

    Response get(String path, String token) {
        return send("GET", path, token, null);
    }

    Response post(String path, String token, Object body) {
        return send("POST", path, token, jsonMapper.writeValueAsString(body));
    }

    Response send(String method, String path, String token, String json) {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json")
                .method(method, json == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(json));
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        try {
            HttpResponse<String> response = HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
            return new Response(response.statusCode(), response.body());
        } catch (IOException | InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    /** İsteği aynı anda {@code times} kez gönderir. */
    static List<Response> inParallel(int times, Supplier<Response> request) {
        return inParallel(Collections.nCopies(times, request));
    }

    static List<Response> inParallel(List<Supplier<Response>> requests) {
        ExecutorService pool = Executors.newFixedThreadPool(requests.size());
        try {
            List<CompletableFuture<Response>> pending = requests.stream()
                    .map(request -> CompletableFuture.supplyAsync(request, pool)).toList();
            return pending.stream().map(CompletableFuture::join).toList();
        } finally {
            pool.shutdown();
        }
    }
}
