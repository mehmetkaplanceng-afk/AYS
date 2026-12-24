package com.example.ays.service;

import com.example.ays.dto.NotificationApproveRequest;
import com.example.ays.dto.PaymentNotificationCreateRequest;
import com.example.ays.entity.AppUser;
import com.example.ays.entity.PaymentNotification;
import com.example.ays.enums.TransactionType;
import com.example.ays.exception.ConflictException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.PaymentNotificationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class PaymentNotificationService {

    private static final String PENDING = "Bekliyor";
    private static final String APPROVED = "Onaylandı";
    private static final String REJECTED = "Reddedildi";

    private final PaymentNotificationRepository paymentNotificationRepository;
    private final CurrentUserService currentUserService;
    private final DuesService duesService;
    private final LedgerService ledgerService;

    @Transactional
    public PaymentNotification create(PaymentNotificationCreateRequest request, AppUser user) {
        PaymentNotification notification = PaymentNotification.builder()
                .user(user)
                .amount(request.getAmount())
                .description(request.getDescription())
                .notificationDate(LocalDateTime.now())
                .status(PENDING)
                .build();
        return paymentNotificationRepository.save(notification);
    }

    /** Bildirilen tutarı hesaba işler; aidat seçildiyse o aidatları ödendi yapar. */
    @Transactional
    public PaymentNotification approve(Long id, NotificationApproveRequest request) {
        PaymentNotification notification = findPendingForUpdate(id);

        if (request.getDuesIds().isEmpty()) {
            ledgerService.recordTransaction(request.getBankAccountId(), TransactionType.INCOME, notification.getAmount(),
                    "Ödeme bildirimi - " + notification.getUser().getFullName() + ": " + notification.getDescription());
        } else {
            duesService.payTogether(notification.getAmount(), request.getDuesIds(), request.getBankAccountId());
        }

        notification.setStatus(APPROVED);
        return paymentNotificationRepository.save(notification);
    }

    @Transactional
    public PaymentNotification reject(Long id) {
        PaymentNotification notification = findPendingForUpdate(id);
        notification.setStatus(REJECTED);
        return paymentNotificationRepository.save(notification);
    }

    @Transactional(readOnly = true)
    public List<PaymentNotification> findAll(AppUser user) {
        if (currentUserService.isAdmin(user)) {
            return paymentNotificationRepository.findAllByOrderByNotificationDateDesc();
        }
        return paymentNotificationRepository.findAllByUserIdOrderByNotificationDateDesc(user.getId());
    }

    private PaymentNotification findPendingForUpdate(Long id) {
        PaymentNotification notification = paymentNotificationRepository.findWithLockById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Bildirim bulunamadı: " + id));
        if (!PENDING.equals(notification.getStatus())) {
            throw new ConflictException("Bu bildirim daha önce sonuçlandırılmış.");
        }
        return notification;
    }
}
