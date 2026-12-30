package com.example.ays.dto;

/** Oturumdaki kişinin bir apartmandaki durumu. Onay beklerken apartmanın yalnızca adı döner. */
public record BuildingResponse(Long id, String name, String address, Integer unitsPerFloor, boolean remindersEnabled,
                               boolean manager, boolean approved, String apartmentNo) {
}
