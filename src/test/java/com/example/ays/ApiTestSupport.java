package com.example.ays;

import com.example.ays.entity.AppSettings;
import com.example.ays.repository.MembershipRepository;
import com.example.ays.repository.BuildingRepository;
import com.example.ays.repository.ApartmentRepository;
import com.example.ays.repository.AnnouncementRepository;
import com.example.ays.repository.ServiceRequestRepository;
import com.example.ays.repository.BuildingDocumentRepository;
import com.example.ays.repository.DocumentContentRepository;
import com.example.ays.entity.Building;
import com.example.ays.entity.Membership;
import com.example.ays.repository.AppSettingsRepository;
import com.example.ays.repository.AppUserRepository;
import com.example.ays.repository.AuthTokenRepository;
import com.example.ays.repository.BankAccountRepository;
import com.example.ays.repository.BankTransactionRepository;
import com.example.ays.repository.DuesRepository;
import com.example.ays.repository.ExpenseRepository;
import com.example.ays.repository.PasswordResetTokenRepository;
import com.example.ays.repository.PaymentNotificationRepository;
import com.example.ays.service.PushTransport;
import com.example.ays.repository.PushSubscriptionRepository;
import com.example.ays.service.MailSenderFactory;
import com.example.ays.service.RateLimiter;
import com.jayway.jsonpath.JsonPath;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpHeaders;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.function.Supplier;

/**
 * Uygulamayı rastgele bir portta ve bellek içi veritabanıyla çalıştırır; gerçek data/ klasörüne dokunmaz.
 * Her testten önce veriler silinir, bir yönetici ve bir sakin kaydedilir.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:ays-test;DB_CLOSE_DELAY=-1")
@Import({ApiTestSupport.Mailbox.class, ApiTestSupport.Phones.class})
abstract class ApiTestSupport {

    static final String PASSWORD = "test-sifresi";
    static final String MAIL_PASSWORD = "postasifresi";

    private static final HttpClient HTTP = HttpClient.newHttpClient();

    /** Gerçek sunucuya göndermek yerine e-postaları biriktirir. */
    @Primary
    @TestComponent
    static class Mailbox extends MailSenderFactory {

        final BlockingQueue<MimeMessage> messages = new LinkedBlockingQueue<>();
        volatile String acceptedPassword;

        Mailbox() {
            super(true);
        }

        @Override
        public JavaMailSender create(AppSettings settings) {
            return new JavaMailSenderImpl() {
                @Override
                protected void doSend(MimeMessage[] mimeMessages, Object[] originalMessages) {
                    if (!settings.getMailPassword().equals(acceptedPassword)) {
                        throw new MailAuthenticationException("hatalı şifre");
                    }
                    messages.addAll(List.of(mimeMessages));
                }
            };
        }
    }

    /** Google veya Apple'a göndermek yerine telefon bildirimlerini biriktirir. */
    @Primary
    @TestComponent
    static class Phones extends PushTransport {

        record Push(URI endpoint, String authorization, byte[] body) {
        }

        final BlockingQueue<Push> pushes = new LinkedBlockingQueue<>();
        volatile int answer = 201;

        @Override
        public int post(URI endpoint, String authorization, byte[] body) {
            pushes.add(new Push(endpoint, authorization, body));
            return answer;
        }
    }

    record Response(int status, String body, HttpHeaders headers) {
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
    PasswordResetTokenRepository resetTokens;
    @Autowired
    AppSettingsRepository settings;
    @Autowired
    RateLimiter rateLimiter;
    @Autowired
    Mailbox mailbox;
    @Autowired
    Phones phones;
    @Autowired
    PushSubscriptionRepository pushSubscriptions;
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

    @Autowired
    MembershipRepository memberships;
    @Autowired
    BuildingRepository buildings;
    @Autowired
    ApartmentRepository apartments;
    @Autowired
    AnnouncementRepository announcements;
    @Autowired
    ServiceRequestRepository serviceRequests;
    @Autowired
    BuildingDocumentRepository documents;
    @Autowired
    DocumentContentRepository documentContents;

    /** İlk yönetici kaydolunca oluşan apartman. */
    long building;

    /** Oturum anahtarları. */
    String admin;
    String resident;

    @BeforeEach
    void resetData() {
        settings.deleteAllInBatch();
        mailbox.acceptedPassword = MAIL_PASSWORD;
        rateLimiter.resetAll();
        mailbox.messages.clear();
        pushSubscriptions.deleteAllInBatch();
        phones.answer = 201;
        phones.pushes.clear();
        resetTokens.deleteAllInBatch();
        documentContents.deleteAllInBatch();
        documents.deleteAllInBatch();
        serviceRequests.deleteAllInBatch();
        announcements.deleteAllInBatch();
        memberships.deleteAllInBatch();
        apartments.deleteAllInBatch();
        notifications.deleteAllInBatch();
        expenses.deleteAllInBatch();
        dues.deleteAllInBatch();
        transactions.deleteAllInBatch();
        accounts.deleteAllInBatch();
        tokens.deleteAllInBatch();
        users.deleteAllInBatch();
        buildings.deleteAllInBatch();
        admin = register("Yönetici", "yonetici@example.test");
        building = buildings.findAll().get(0).getId();
        resident = register("Sakin", "sakin@example.test");
        join("sakin@example.test", building, null, false);
    }

    String register(String fullName, String email) {
        return post("/api/auth/register", null,
                Map.of("fullName", fullName, "email", email, "password", PASSWORD, "recaptchaToken", "gecerli")).read("$.token");
    }

    /** Kişiyi yönetici onayı beklemeden apartmana ekler. */
    void join(String email, long buildingId, String apartmentNo, boolean manager) {
        memberships.save(Membership.builder()
                .user(users.findByEmail(email).orElseThrow())
                .building(buildings.findById(buildingId).orElseThrow())
                .approved(true).manager(manager).apartmentNo(apartmentNo).build());
    }

    long createBuilding(String name) {
        return buildings.save(Building.builder().name(name).build()).getId();
    }

    long userId(String email) {
        return users.findByEmail(email).orElseThrow().getId();
    }

    /** İsteği belirli bir apartman için gönderir. */
    Response in(long buildingId, String method, String path, String token, Object body) {
        return sendWithHeaders(method, path, body == null ? null : jsonMapper.writeValueAsString(body),
                Map.of("Authorization", "Bearer " + token, "X-Building-Id", String.valueOf(buildingId)));
    }

    Response login(String email, String password) {
        return post("/api/auth/login", null, Map.of("email", email, "password", password, "recaptchaToken", "gecerli"));
    }

    Map<String, Object> mailSettings(String password) {
        return Map.of("mailAddress", "ays@example.test", "mailPassword", password, "mailHost", "smtp.gmail.com",
                "mailPort", 587, "baseUrl", "http://ays.test/");
    }

    Response put(String path, String token, Object body) {
        return send("PUT", path, token, jsonMapper.writeValueAsString(body));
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
        return sendWithHeaders(method, path, json,
                token == null ? Map.of() : Map.of("Authorization", "Bearer " + token));
    }

    Response sendWithHeaders(String method, String path, String json, Map<String, String> headers) {
        return sendBody(method, path, json, "application/json", headers);
    }

    Response sendBody(String method, String path, String json, String contentType, Map<String, String> headers) {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", contentType)
                .method(method, json == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(json));
        headers.forEach(request::header);
        try {
            HttpResponse<String> response = HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
            return new Response(response.statusCode(), response.body(), response.headers());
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
