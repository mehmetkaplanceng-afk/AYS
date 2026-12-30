package com.example.ays.dto;

import com.example.ays.enums.MemberRole;

/** {@code passwordResettable}: isteği yapan yönetici bu kişiye yeni şifre verebilir mi. */
public record MemberResponse(Long id, String fullName, String email, MemberRole role, String apartmentNo,
                             boolean approved, boolean passwordResettable) {
}
