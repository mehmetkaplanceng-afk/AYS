package com.example.ays.dto;

import com.example.ays.enums.UserRole;

import java.util.List;

public record ProfileResponse(Long id, String fullName, String email, UserRole role, List<BuildingResponse> buildings) {
}
