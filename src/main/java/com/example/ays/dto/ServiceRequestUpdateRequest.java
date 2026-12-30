package com.example.ays.dto;

import com.example.ays.enums.RequestStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ServiceRequestUpdateRequest {

    @NotNull
    private RequestStatus status;

    @Size(max = 1000)
    private String reply;
}
