package com.example.ays.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class AnnouncementSaveRequest {

    @NotBlank
    @Size(max = 150)
    private String title;

    @NotBlank
    @Size(max = 4000)
    private String body;

    private boolean pinned;

    /** Yeni duyuru, apartmandaki herkese e-postayla da gider. */
    private boolean sendEmail;
}
