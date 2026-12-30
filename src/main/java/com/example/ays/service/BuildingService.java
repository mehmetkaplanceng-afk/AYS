package com.example.ays.service;

import com.example.ays.dto.BuildingOption;
import com.example.ays.dto.BuildingResponse;
import com.example.ays.dto.BuildingSaveRequest;
import com.example.ays.dto.ProfileResponse;
import com.example.ays.entity.AppUser;
import com.example.ays.entity.Building;
import com.example.ays.entity.Membership;
import com.example.ays.enums.UserRole;
import com.example.ays.exception.ConflictException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.AnnouncementRepository;
import com.example.ays.repository.ApartmentRepository;
import com.example.ays.repository.BankAccountRepository;
import com.example.ays.repository.BuildingDocumentRepository;
import com.example.ays.repository.BuildingRepository;
import com.example.ays.repository.DuesRepository;
import com.example.ays.repository.ExpenseRepository;
import com.example.ays.repository.MembershipRepository;
import com.example.ays.repository.PaymentNotificationRepository;
import com.example.ays.repository.ServiceRequestRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class BuildingService {

    private final BuildingRepository buildingRepository;
    private final MembershipRepository membershipRepository;
    private final PushService pushService;
    private final ApartmentRepository apartmentRepository;
    private final AnnouncementRepository announcementRepository;
    private final DuesRepository duesRepository;
    private final ExpenseRepository expenseRepository;
    private final BankAccountRepository bankAccountRepository;
    private final PaymentNotificationRepository paymentNotificationRepository;
    private final ServiceRequestRepository serviceRequestRepository;
    private final BuildingDocumentRepository documentRepository;
    private final RateLimiter rateLimiter;

    @Transactional(readOnly = true)
    public List<BuildingOption> options() {
        return buildingRepository.findAllByOrderByName().stream()
                .map(building -> new BuildingOption(building.getId(), building.getName())).toList();
    }

    @Transactional(readOnly = true)
    public ProfileResponse profile(AppUser user) {
        Map<Long, Membership> own = membershipRepository.findAllByUserId(user.getId()).stream()
                .collect(Collectors.toMap(m -> m.getBuilding().getId(), Function.identity()));
        boolean admin = user.getRole() == UserRole.ADMIN;
        List<BuildingResponse> buildings = buildingRepository.findAllByOrderByName().stream()
                .filter(building -> admin || own.containsKey(building.getId()))
                .map(building -> describe(building, own.get(building.getId()), admin))
                .toList();
        return new ProfileResponse(user.getId(), user.getFullName(), user.getEmail(), user.getRole(), buildings);
    }

    private static BuildingResponse describe(Building building, Membership membership, boolean admin) {
        String apartmentNo = membership == null ? null : membership.getApartmentNo();
        if (!admin && !membership.isApproved()) {
            return new BuildingResponse(building.getId(), building.getName(), null, null, false, false, false, apartmentNo);
        }
        return new BuildingResponse(building.getId(), building.getName(), building.getAddress(), building.getUnitsPerFloor(),
                building.isRemindersEnabled(), admin || membership.isManager(), true, apartmentNo);
    }

    @Transactional
    public Building create(BuildingSaveRequest request) {
        return buildingRepository.save(apply(new Building(), request));
    }

    @Transactional
    public Building update(BuildingAccess access, BuildingSaveRequest request) {
        return buildingRepository.save(apply(findForUpdate(access.buildingId()), request));
    }

    private Building apply(Building building, BuildingSaveRequest request) {
        String name = request.getName().trim();
        boolean taken = buildingRepository.findAll().stream()
                .anyMatch(other -> !other.getId().equals(building.getId()) && ApartmentService.same(other.getName(), name));
        if (taken) {
            throw new ConflictException("Bu adla kayıtlı bir apartman zaten var.");
        }
        building.setName(name);
        building.setAddress(request.getAddress() == null || request.getAddress().isBlank() ? null : request.getAddress().trim());
        building.setUnitsPerFloor(request.getUnitsPerFloor());
        building.setRemindersEnabled(request.isRemindersEnabled());
        return building;
    }

    /** Yalnızca hiç kaydı ve üyesi olmayan apartman silinebilir. */
    @Transactional
    public void delete(Long id) {
        Building building = findForUpdate(id);
        List<Membership> members = membershipRepository.findAllByBuildingId(id);
        boolean used = members.stream().anyMatch(member -> member.getUser().getRole() != UserRole.ADMIN)
                || duesRepository.existsByBuildingId(id) || expenseRepository.existsByBuildingId(id)
                || bankAccountRepository.existsByBuildingId(id) || paymentNotificationRepository.existsByBuildingId(id)
                || serviceRequestRepository.existsByBuildingId(id) || documentRepository.existsByBuildingId(id);
        if (used) {
            throw new ConflictException("Kaydı veya üyesi olan apartman silinemez.");
        }
        if (buildingRepository.count() == 1) {
            throw new ConflictException("Sistemde en az bir apartman kalmalı.");
        }
        membershipRepository.deleteAll(members);
        apartmentRepository.deleteAll(apartmentRepository.findAllByBuildingId(id));
        announcementRepository.deleteAll(announcementRepository.findAllByBuildingIdOrderByPinnedDescCreatedAtDesc(id));
        buildingRepository.delete(building);
    }

    /** Kişi apartmana katılmak ister; yönetici onaylayana kadar hiçbir bilgi göremez. */
    @Transactional
    public void requestToJoin(AppUser user, Long buildingId, String apartmentNo) {
        rateLimiter.acquire("join:" + user.getId(), 10, Duration.ofHours(1));
        Building building = buildingRepository.findById(buildingId)
                .orElseThrow(() -> new ResourceNotFoundException("Apartman bulunamadı: " + buildingId));
        if (membershipRepository.findByUserIdAndBuildingId(user.getId(), buildingId).isPresent()) {
            throw new ConflictException("Bu apartman için zaten kaydınız var.");
        }
        membershipRepository.save(Membership.builder()
                .user(user).building(building).apartmentNo(apartmentNo.trim()).build());
        pushService.sendToManagers(building, "Yeni katılma isteği",
                user.getFullName() + ", " + apartmentNo.trim() + " için onay bekliyor.", "kullanicilar");
    }

    private Building findForUpdate(Long id) {
        return buildingRepository.findWithLockById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Apartman bulunamadı: " + id));
    }
}
