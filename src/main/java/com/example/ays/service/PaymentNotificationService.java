package com.example.ays.service;

import com.example.ays.dto.NotificationApproveRequest;
import com.example.ays.dto.PaymentNotificationCreateRequest;
import com.example.ays.entity.PaymentNotification;
import com.example.ays.enums.TransactionType;
import com.example.ays.exception.ConflictException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.PaymentNotificationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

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

    @Transactional
    public PaymentNotification create(PaymentNotificationCreateRequest request, BuildingAccess access) {
        PaymentNotification notification = PaymentNotification.builder()
                .building(access.building())
                .user(access.user())
                .amount(request.getAmount())
                .description(request.getDescription())
                .notificationDate(LocalDateTime.now())
                .status(PENDING)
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
    public PaymentNotification reject(BuildingAccess access, Long id) {
        PaymentNotification notification = findPendingForUpdate(access, id);
        notification.setStatus(REJECTED);
        tellSender(access, notification, "Ödeme bildiriminiz reddedildi", " hesaba işlenmedi. Nedenini yönetime sorabilirsiniz.");
        return paymentNotificationRepository.save(notification);
    }

    @Transactional(readOnly = true)
    public List<PaymentNotification> findAll(BuildingAccess access) {
        if (access.isManager()) {
            return paymentNotificationRepository.findAllByBuildingIdOrderByNotificationDateDesc(access.buildingId());
        }
        return paymentNotificationRepository.findAllByBuildingIdAndUserIdOrderByNotificationDateDesc(access.buildingId(), access.user().getId());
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
