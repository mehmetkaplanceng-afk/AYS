package com.example.ays.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class ApartmentsCreateRequest {

    @NotEmpty
    @Size(max = 300)
    private List<@NotBlank @Size(max = 50) String> names;
}
