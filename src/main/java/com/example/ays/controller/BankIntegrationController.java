package com.example.ays.controller;

import com.example.ays.dto.BankTopUpRequest;
import com.example.ays.entity.BankAccount;
import com.example.ays.service.BankIntegrationService;
import com.example.ays.service.BuildingAccess;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/bank-integrations")
@RequiredArgsConstructor
public class BankIntegrationController {

    private final BankIntegrationService bankIntegrationService;

    @PostMapping("/top-up")
    public BankAccount topUp(BuildingAccess access, @Valid @RequestBody BankTopUpRequest request) {
        access.requireManager();
        return bankIntegrationService.topUp(access, request);
    }
}
