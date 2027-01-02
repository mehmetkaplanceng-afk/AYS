package com.example.ays.service;

import com.example.ays.dto.NotificationApproveRequest;
import com.example.ays.dto.PaymentNotificationCreateRequest;
import com.example.ays.entity.PaymentNotification;
import com.example.ays.enums.TransactionType;
import com.example.ays.exception.ConflictException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.BuildingRepository;
import com.example.ays.repository.PaymentNotificationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class PaymentNotificationService {

    private static final String PENDING = "Bekliyor";
    private static final String APPROVED = "Onaylandı";
    private static final String REJECTED = "Reddedildi";

    private final PaymentNotificationRepository paymentNotificationRepository;
    private final DuesService duesService;
    private final LedgerService ledgerService;
    private final PushService pushService;
    private final BuildingRepository buildingRepository;

    @Transactional
    public PaymentNotification create(PaymentNotificationCreateRequest request, BuildingAccess access) {
        List<Long> duesIds = request.getDuesIds().stream().distinct().sorted().toList();
        if (!duesIds.isEmpty()) {
            // Aynı anda gelen iki bildirim aynı aidatı iki kez bildiremesin
            buildingRepository.findWithLockById(access.buildingId());
            duesService.checkReported(access, duesIds, request.getAmount());
            if (!Collections.disjoint(reportedDues(access.buildingId()), duesIds)) {
                throw new ConflictException("Bu aidat için onay bekleyen bir bildirim zaten var.");
            }
        }
        PaymentNotification notification = PaymentNotification.builder()
                .building(access.building())
                .user(access.user())
                .amount(request.getAmount())
                .description(request.getDescription())
                .notificationDate(LocalDateTime.now())
                .status(PENDING)
                .duesIds(duesIds)
                .build();
        pushService.sendToManagers(access.building(), "Yeni ödeme bildirimi",
                access.user().getFullName() + ", " + money(request.getAmount()) + " ödediğini bildirdi.", "bildirimler");
        return paymentNotificationRepository.save(notification);
    }

    /** Bildirilen tutarı hesaba işler; aidat seçildiyse o aidatları ödendi yapar. */
    @Transactional
    public PaymentNotification approve(BuildingAccess access, Long id, NotificationApproveRequest request) {
        PaymentNotification notification = findPendingForUpdate(access, id);

        if (request.getDuesIds().isEmpty()) {
            ledgerService.recordTransaction(access.buildingId(), request.getBankAccountId(), TransactionType.INCOME, notification.getAmount(),
                    "Ödeme bildirimi - " + notification.getUser().getFullName() + ": " + notification.getDescription());
        } else {
            duesService.payTogether(access, notification.getAmount(), request.getDuesIds(), request.getBankAccountId());
        }

        notification.setStatus(APPROVED);
        tellSender(access, notification, "Ödemeniz onaylandı", " hesaba işlendi.");
        return paymentNotificationRepository.save(notification);
    }

    @Transactional
    public PaymentNotification reject(BuildingAccess access, Long id, String reason) {
        PaymentNotification notification = findPendingForUpdate(access, id);
        notification.setStatus(REJECTED);
        notification.setRejectReason(reason == null || reason.isBlank() ? null : reason.trim());
        tellSender(access, notification, "Ödeme bildiriminiz reddedildi", " hesaba işlenmedi. "
                + (notification.getRejectReason() == null ? "Nedenini yönetime sorabilirsiniz." : "Neden: " + notification.getRejectReason()));
        return paymentNotificationRepository.save(notification);
    }

    @Transactional(readOnly = true)
    public List<PaymentNotification> findAll(BuildingAccess access) {
        if (access.isManager()) {
            return paymentNotificationRepository.findAllByBuildingIdOrderByNotificationDateDesc(access.buildingId());
        }
        return paymentNotificationRepository.findAllByBuildingIdAndUserIdOrderByNotificationDateDesc(access.buildingId(), access.user().getId());
    }

    /** Gönderen, sonuçlanmamış bildirimini geri çekebilir. */
    @Transactional
    public void withdraw(BuildingAccess access, Long id) {
        PaymentNotification notification = findPendingForUpdate(access, id);
        if (!notification.getUser().getId().equals(access.user().getId())) {
            throw new ResourceNotFoundException("Bildirim bulunamadı: " + id);
        }
        paymentNotificationRepository.delete(notification);
    }

    /** Ödendiği bildirilmiş, yönetim onayı bekleyen aidatlar. */
    @Transactional(readOnly = true)
    public Set<Long> reportedDues(Long buildingId) {
        return paymentNotificationRepository.findAllByBuildingIdAndStatus(buildingId, PENDING).stream()
                .flatMap(notification -> notification.getDuesIds().stream()).collect(Collectors.toSet());
    }

    private void tellSender(BuildingAccess access, PaymentNotification notification, String title, String result) {
        pushService.send(List.of(notification.getUser().getId()), access.building(), title,
                money(notification.getAmount()) + result, "bildirimler");
    }

    private static String money(BigDecimal amount) {
        return String.format(Locale.forLanguageTag("tr-TR"), "%,.2f ₺", amount);
    }

    private PaymentNotification findPendingForUpdate(BuildingAccess access, Long id) {
        PaymentNotification notification = paymentNotificationRepository.findWithLockByIdAndBuildingId(id, access.buildingId())
                .orElseThrow(() -> new ResourceNotFoundException("Bildirim bulunamadı: " + id));
        if (!PENDING.equals(notification.getStatus())) {
            throw new ConflictException("Bu bildirim daha önce sonuçlandırılmış.");
        }
        return notification;
    }
}
