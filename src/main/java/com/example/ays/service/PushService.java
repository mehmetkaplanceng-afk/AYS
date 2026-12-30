package com.example.ays.service;

import com.example.ays.dto.PushSubscribeRequest;
import com.example.ays.entity.AppSettings;
import com.example.ays.entity.AppUser;
import com.example.ays.entity.Building;
import com.example.ays.entity.PushSubscription;
import com.example.ays.enums.UserRole;
import com.example.ays.repository.AppSettingsRepository;
import com.example.ays.repository.AppUserRepository;
import com.example.ays.repository.MembershipRepository;
import com.example.ays.repository.PushSubscriptionRepository;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.interfaces.ECPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Uygulama kapalıyken de telefona düşen bildirimler. Gönderim, asıl işlemi bekletmez ve başarısız kılmaz. */
@Service
public class PushService {

    private static final Logger log = LoggerFactory.getLogger(PushService.class);
    private static final int MAX_DEVICES = 10;
    private static final int MAX_BODY = 180;
    /** Sunucu yalnızca bilinen bildirim servislerine bağlanır; aksi halde yerel ağa istek attırılabilirdi. */
    private static final List<String> SERVICES = List.of("fcm.googleapis.com", "push.services.mozilla.com",
            "push.apple.com", "notify.windows.com");

    private final PushSubscriptionRepository subscriptions;
    private final MembershipRepository memberships;
    private final AppUserRepository users;
    private final AppSettingsRepository settingsRepository;
    private final PushTransport transport;
    private final JsonMapper json;
    private final String contact;
    private final ExecutorService queue = new ThreadPoolExecutor(4, 4, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(5000));

    public PushService(PushSubscriptionRepository subscriptions, MembershipRepository memberships, AppUserRepository users,
                       AppSettingsRepository settingsRepository, PushTransport transport, JsonMapper json,
                       @Value("${ays.push.contact}") String contact) {
        this.subscriptions = subscriptions;
        this.memberships = memberships;
        this.users = users;
        this.settingsRepository = settingsRepository;
        this.transport = transport;
        this.json = json;
        this.contact = contact;
    }

    public String publicKey() {
        return keys().getPushPublicKey();
    }

    /** İmza anahtarı ilk gerektiğinde üretilir. Değişirse bütün cihazların yeniden abone olması gerekir. */
    private synchronized AppSettings keys() {
        AppSettings settings = settingsRepository.findById(AppSettings.ID).orElseGet(AppSettings::new);
        if (settings.getPushPublicKey() == null) {
            KeyPair keys = PushCrypto.createKeys();
            settings.setPushPublicKey(PushCrypto.encode(PushCrypto.encodePoint((ECPublicKey) keys.getPublic())));
            settings.setPushPrivateKey(PushCrypto.encode(keys.getPrivate().getEncoded()));
            settings = settingsRepository.save(settings);
        }
        return settings;
    }

    /** Aynı telefonda başka biri giriş yaptıysa bildirimler artık ona gider. */
    @Transactional
    public void subscribe(AppUser user, PushSubscribeRequest request) {
        requireValid(request);
        PushSubscription subscription = subscriptions.findByEndpoint(request.endpoint())
                .orElseGet(() -> PushSubscription.builder().endpoint(request.endpoint()).createdAt(LocalDateTime.now()).build());
        subscription.setUser(user);
        subscription.setP256dh(request.keys().p256dh());
        subscription.setAuth(request.keys().auth());
        subscriptions.saveAndFlush(subscription);
        subscriptions.findAllByUserIdOrderByIdDesc(user.getId()).stream().skip(MAX_DEVICES).forEach(subscriptions::delete);
    }

    private static void requireValid(PushSubscribeRequest request) {
        try {
            URI endpoint = URI.create(request.endpoint());
            String host = endpoint.getHost();
            if ("https".equals(endpoint.getScheme()) && host != null && endpoint.getPort() == -1 && endpoint.getUserInfo() == null
                    && SERVICES.stream().anyMatch(service -> host.equals(service) || host.endsWith("." + service))
                    && PushCrypto.decode(request.keys().auth()).length == 16) {
                PushCrypto.publicKey(PushCrypto.decode(request.keys().p256dh()));
                return;
            }
        } catch (IllegalArgumentException | GeneralSecurityException e) {
            log.debug("Bildirim aboneliği reddedildi", e);
        }
        throw new IllegalArgumentException("Bu tarayıcının bildirim servisi desteklenmiyor.");
    }

    public void unsubscribe(AppUser user, String endpoint) {
        subscriptions.deleteOfUser(endpoint, user.getId());
    }

    public boolean hasDevice(Long userId) {
        return subscriptions.existsByUserId(userId);
    }

    /** Apartmanın yöneticileri; ayrı yöneticisi yoksa genel yöneticiler. */
    public void sendToManagers(Building building, String title, String body, String page) {
        List<Long> managers = memberships.findAllByBuildingId(building.getId()).stream()
                .filter(m -> m.isApproved() && m.isManager()).map(m -> m.getUser().getId()).toList();
        send(managers.isEmpty() ? users.findAllByRole(UserRole.ADMIN).stream().map(AppUser::getId).toList() : managers,
                building, title, body, page);
    }

    /** {@code page}, bildirime dokununca açılacak sayfadır. */
    public void send(Collection<Long> userIds, Building building, String title, String body, String page) {
        List<Long> recipients = List.copyOf(userIds);
        String shortBody = body.length() > MAX_BODY ? body.substring(0, MAX_BODY).trim() + "…" : body;
        byte[] message = json.writeValueAsBytes(Map.of("title", title, "body", shortBody, "site", building.getName(),
                "url", "/?bina=" + building.getId() + "#" + page));
        // Kaydedilemeyen bir işlemin bildirimi gitmesin
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    enqueue(recipients, message);
                }
            });
        } else {
            enqueue(recipients, message);
        }
    }

    private void enqueue(List<Long> recipients, byte[] message) {
        try {
            queue.execute(() -> subscriptions.findAllByUserIdIn(recipients).forEach(device -> {
                try {
                    queue.execute(() -> deliver(device, message));
                } catch (RejectedExecutionException e) {
                    log.warn("Bildirim sırası dolu, bildirim atlandı");
                }
            }));
        } catch (RejectedExecutionException e) {
            log.warn("Bildirim sırası dolu, bildirim atlandı");
        }
    }

    private void deliver(PushSubscription device, byte[] message) {
        try {
            URI endpoint = URI.create(device.getEndpoint());
            AppSettings keys = keys();
            String authorization = PushCrypto.authorization(endpoint, contact, keys.getPushPublicKey(), keys.getPushPrivateKey(),
                    Instant.now().plus(Duration.ofHours(12)));
            int status = transport.post(endpoint, authorization, PushCrypto.encrypt(message, device.getP256dh(), device.getAuth()));
            if (status == 404 || status == 410) {
                // Uygulama silinmiş veya bildirim izni kaldırılmış
                subscriptions.deleteEndpoint(device.getEndpoint());
            } else if (status >= 300) {
                log.warn("Bildirim sunucusu {} bildirimi kabul etmedi: {}", endpoint.getHost(), status);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.warn("Bildirim gönderilemedi: {}", e.toString());
        }
    }

    @PreDestroy
    void stop() {
        queue.shutdown();
    }
}
