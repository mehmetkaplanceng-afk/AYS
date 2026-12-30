package com.example.ays.service;

import com.example.ays.entity.AppUser;
import com.example.ays.entity.Building;
import com.example.ays.entity.Membership;
import com.example.ays.enums.UserRole;
import com.example.ays.exception.ForbiddenException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.BuildingRepository;
import com.example.ays.repository.MembershipRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class BuildingAccessService {

    private final BuildingRepository buildingRepository;
    private final MembershipRepository membershipRepository;

    /**
     * Kişinin apartmandaki yetkisini bulur. Apartman belirtilmediyse ve kişi tek bir apartmana erişebiliyorsa
     * o kullanılır; birden fazlaysa işlemin yanlış apartmana yazılmaması için istek reddedilir.
     */
    @Transactional(readOnly = true)
    public BuildingAccess resolve(AppUser user, Long buildingId) {
        return user.getRole() == UserRole.ADMIN ? resolveAdmin(user, buildingId) : resolveMember(user, buildingId);
    }

    private BuildingAccess resolveAdmin(AppUser user, Long buildingId) {
        Building building = buildingId == null
                ? onlyOne(buildingRepository.findAll())
                : buildingRepository.findById(buildingId)
                        .orElseThrow(() -> new ResourceNotFoundException("Apartman bulunamadı: " + buildingId));
        return new BuildingAccess(user, building,
                membershipRepository.findByUserIdAndBuildingId(user.getId(), building.getId()).orElse(null));
    }

    private BuildingAccess resolveMember(AppUser user, Long buildingId) {
        List<Membership> approved = membershipRepository.findAllByUserId(user.getId()).stream()
                .filter(Membership::isApproved).toList();
        if (approved.isEmpty()) {
            throw new ForbiddenException("Apartman üyeliğiniz henüz onaylanmadı.");
        }
        Membership membership = buildingId == null
                ? onlyOne(approved)
                : approved.stream().filter(m -> m.getBuilding().getId().equals(buildingId)).findFirst()
                        .orElseThrow(() -> new ForbiddenException("Bu apartmana erişiminiz yok."));
        return new BuildingAccess(user, membership.getBuilding(), membership);
    }

    private static <T> T onlyOne(List<T> candidates) {
        if (candidates.size() != 1) {
            throw new IllegalArgumentException("İşlemin hangi apartman için yapılacağını seçin.");
        }
        return candidates.get(0);
    }
}
