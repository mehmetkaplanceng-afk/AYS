package com.example.ays.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class NotificationApproveRequest {

    @NotNull
    private Long bankAccountId;

    /** Bu ödemeyle kapanan aidatlar. Boşsa tutar hesaba genel gelir olarak girer. */
    @NotNull
    private List<@NotNull Long> duesIds = List.of();
}
