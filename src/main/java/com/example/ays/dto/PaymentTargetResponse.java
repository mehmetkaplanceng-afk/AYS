package com.example.ays.dto;

/** Sakinin aidatını yatıracağı hesap; bakiye ve hareketler sakine gönderilmez. */
public record PaymentTargetResponse(Long id, String accountName, String iban) {
}
