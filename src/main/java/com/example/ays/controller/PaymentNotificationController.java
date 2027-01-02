package com.example.ays.controller;

import com.example.ays.dto.NotificationApproveRequest;
import com.example.ays.dto.NotificationRejectRequest;
import com.example.ays.dto.PaymentNotificationCreateRequest;
import com.example.ays.entity.PaymentNotification;
import com.example.ays.service.BuildingAccess;
import com.example.ays.service.PaymentNotificationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class PaymentNotificationController {

    private final PaymentNotificationService paymentNotificationService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PaymentNotification create(BuildingAccess access, @Valid @RequestBody PaymentNotificationCreateRequest request) {
        return paymentNotificationService.create(request, access);
    }

    @GetMapping
    public List<PaymentNotification> findAll(BuildingAccess access) {
        return paymentNotificationService.findAll(access);
    }

    @PostMapping("/{id}/approve")
    public PaymentNotification approve(BuildingAccess access, @PathVariable Long id,
                                       @Valid @RequestBody NotificationApproveRequest request) {
        access.requireManager();
        return paymentNotificationService.approve(access, id, request);
    }

    @PostMapping("/{id}/reject")
    public PaymentNotification reject(BuildingAccess access, @PathVariable Long id,
                                      @Valid @RequestBody(required = false) NotificationRejectRequest request) {
        access.requireManager();
        return paymentNotificationService.reject(access, id, request == null ? null : request.getReason());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void withdraw(BuildingAccess access, @PathVariable Long id) {
        paymentNotificationService.withdraw(access, id);
    }
}
