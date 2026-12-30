package com.example.ays.dto;

/** Daire planındaki bir daire. Sakinler de görür; bu yüzden ödeme durumu ve oturan kişi yer almaz. */
public record ApartmentResponse(Long id, String name, boolean own, boolean managerHome) {
}
