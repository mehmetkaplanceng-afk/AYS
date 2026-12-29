package com.example.ays.dto;

import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ApartmentAssignRequest {

    /** Boş gönderilirse kişinin daire bağlantısı kaldırılır. */
    @Size(max = 255)
    private String apartmentNo;
}
