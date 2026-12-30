package com.example.ays.dto;

import java.time.LocalDateTime;

public record AnnouncementResponse(Long id, String title, String body, boolean pinned, String authorName,
                                   LocalDateTime createdAt, boolean unread) {
}
