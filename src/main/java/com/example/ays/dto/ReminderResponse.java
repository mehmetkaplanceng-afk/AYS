package com.example.ays.dto;

/** {@code apartments}: e-posta gönderilecek daire; {@code withoutEmail}: kayıtlı sakini olmayan daire sayısı. */
public record ReminderResponse(int apartments, int withoutEmail) {
}
