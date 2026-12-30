package com.example.ays.service;

import com.example.ays.dto.ApartmentResponse;
import com.example.ays.entity.Apartment;
import com.example.ays.entity.Building;
import com.example.ays.enums.UserRole;
import com.example.ays.exception.ConflictException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.ApartmentRepository;
import com.example.ays.repository.BuildingRepository;
import com.example.ays.repository.DuesRepository;
import com.example.ays.repository.MembershipRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ApartmentService {

    private static final Locale TURKISH = Locale.forLanguageTag("tr-TR");

    private final ApartmentRepository apartmentRepository;
    private final BuildingRepository buildingRepository;
    private final MembershipRepository membershipRepository;
    private final DuesRepository duesRepository;

    /** Arayüzdeki gibi yalnızca büyük-küçük harfi ve kenar boşluğu farklı yazımlar aynı daire sayılır. */
    static String key(String apartmentNo) {
        return apartmentNo.trim().toLowerCase(TURKISH);
    }

    static boolean same(String first, String second) {
        return first != null && second != null && key(first).equals(key(second));
    }

    @Transactional(readOnly = true)
    public List<ApartmentResponse> findAll(BuildingAccess access) {
        Set<String> managerHomes = membershipRepository.findAllByBuildingId(access.buildingId()).stream()
                .filter(m -> m.isApproved() && m.getApartmentNo() != null)
                .filter(m -> m.isManager() || m.getUser().getRole() == UserRole.ADMIN)
                .map(m -> key(m.getApartmentNo()))
                .collect(Collectors.toSet());
        return apartmentRepository.findAllByBuildingId(access.buildingId()).stream()
                .map(a -> new ApartmentResponse(a.getId(), a.getName(), same(a.getName(), access.apartmentNo()),
                        managerHomes.contains(key(a.getName()))))
                .toList();
    }

    /** Daireyi bulur, yoksa ekler; kayıtlı yazımını döndürür. */
    @Transactional(propagation = Propagation.MANDATORY)
    public String register(Long buildingId, String name) {
        return registerAll(buildingId, List.of(name)).get(0);
    }

    @Transactional
    public List<String> registerAll(Long buildingId, List<String> names) {
        // Apartman satırı kilitlenir; aynı anda gelen iki istek aynı daireyi iki kez ekleyemez
        Building building = buildingRepository.findWithLockById(buildingId)
                .orElseThrow(() -> new ResourceNotFoundException("Apartman bulunamadı: " + buildingId));
        Map<String, String> known = apartmentRepository.findAllByBuildingId(buildingId).stream()
                .collect(Collectors.toMap(a -> key(a.getName()), Apartment::getName, (first, second) -> first));
        return names.stream().map(name -> known.computeIfAbsent(key(name), k -> apartmentRepository.save(
                Apartment.builder().building(building).name(name.trim()).build()).getName())).toList();
    }

    @Transactional
    public void delete(BuildingAccess access, Long id) {
        Apartment apartment = apartmentRepository.findByIdAndBuildingId(id, access.buildingId())
                .orElseThrow(() -> new ResourceNotFoundException("Daire bulunamadı: " + id));
        boolean used = duesRepository.findAllByBuildingId(access.buildingId()).stream()
                .anyMatch(dues -> same(dues.getApartmentNo(), apartment.getName()))
                || membershipRepository.findAllByBuildingId(access.buildingId()).stream()
                .anyMatch(membership -> same(membership.getApartmentNo(), apartment.getName()));
        if (used) {
            throw new ConflictException("Aidatı veya kayıtlı kişisi olan daire silinemez.");
        }
        apartmentRepository.delete(apartment);
    }
}
