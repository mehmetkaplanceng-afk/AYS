package com.example.ays.dto;

import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class NotificationRejectRequest {

    /** Sakine gösterilir. */
    @Size(max = 255)
    private String reason;
}
