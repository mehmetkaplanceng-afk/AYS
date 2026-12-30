package com.example.ays.service;

import com.example.ays.dto.MemberResponse;
import com.example.ays.entity.AppUser;
import com.example.ays.entity.Membership;
import com.example.ays.enums.MemberRole;
import com.example.ays.enums.UserRole;
import com.example.ays.exception.ConflictException;
import com.example.ays.exception.ForbiddenException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.AppUserRepository;
import com.example.ays.repository.AuthTokenRepository;
import com.example.ays.repository.MembershipRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class UserService {

    private final AppUserRepository appUserRepository;
    private final AuthTokenRepository authTokenRepository;
    private final MembershipRepository membershipRepository;
    private final PushService pushService;
    private final ApartmentService apartmentService;

    /** Apartmanın üyeleri ve onay bekleyenler. Genel yöneticiler her apartmanın listesinde yer alır. */
    @Transactional(readOnly = true)
    public List<MemberResponse> findAll(BuildingAccess access) {
        Map<Long, Membership> members = membershipRepository.findAllByBuildingId(access.buildingId()).stream()
                .collect(Collectors.toMap(m -> m.getUser().getId(), Function.identity()));
        return appUserRepository.findAllByOrderByFullName().stream()
                .filter(user -> user.getRole() == UserRole.ADMIN || members.containsKey(user.getId()))
                .map(user -> describe(access, user, members.get(user.getId())))
                .toList();
    }

    @Transactional
    public MemberResponse assignApartment(BuildingAccess access, Long id, String apartmentNo) {
        AppUser user = findForUpdate(id);
        Membership membership = findMembership(access, user);
        membership.setApartmentNo(apartmentNo == null || apartmentNo.isBlank()
                ? null : apartmentService.register(access.buildingId(), apartmentNo));
        return describe(access, user, membershipRepository.save(membership));
    }

    @Transactional
    public MemberResponse approve(BuildingAccess access, Long id, String apartmentNo) {
        AppUser user = findForUpdate(id);
        Membership membership = findMembership(access, user);
        membership.setApproved(true);
        membership.setApartmentNo(apartmentNo == null || apartmentNo.isBlank()
                ? null : apartmentService.register(access.buildingId(), apartmentNo));
        pushService.send(List.of(id), access.building(), "Kaydınız onaylandı",
                access.building().getName() + " bilgilerini artık görebilirsiniz.", "genel");
        return describe(access, user, membershipRepository.save(membership));
    }

    /** Katılma isteğini reddeder veya taşınan kişinin erişimini kaldırır. Hesabı ve geçmiş kayıtları silinmez. */
    @Transactional
    public void remove(BuildingAccess access, Long id) {
        AppUser user = findForUpdate(id);
        if (user.getRole() == UserRole.ADMIN || id.equals(access.user().getId())) {
            throw new ConflictException("Genel yönetici ve kendi hesabınız apartmandan çıkarılamaz.");
        }
        membershipRepository.delete(findMembership(access, user));
    }

    /** Rolü değişen kullanıcının oturumları kapatılır; yeni yetkisi tekrar giriş yapınca geçerli olur. */
    @Transactional
    public MemberResponse changeRole(BuildingAccess access, Long id, MemberRole role) {
        // Yönetici satırları kilitlenir; iki yönetici aynı anda birbirinin yetkisini alıp sistemi yöneticisiz bırakamaz.
        List<AppUser> admins = appUserRepository.findWithLockByRole(UserRole.ADMIN);
        AppUser user = findForUpdate(id);
        if (user.getRole() == UserRole.ADMIN || role == MemberRole.ADMIN) {
            access.requireAdmin();
        }
        Membership membership = findMembership(access, user);
        if (roleOf(user, membership) == role) {
            return describe(access, user, membership);
        }
        if (!membership.isApproved()) {
            throw new ConflictException("Önce kişinin katılma isteğini onaylayın.");
        }
        if (user.getRole() == UserRole.ADMIN && admins.size() == 1) {
            throw new ConflictException("Sistemde en az bir genel yönetici kalmalı.");
        }
        user.setRole(role == MemberRole.ADMIN ? UserRole.ADMIN : UserRole.USER);
        membership.setManager(role == MemberRole.MANAGER);
        authTokenRepository.deleteByUserId(id);
        appUserRepository.save(user);
        return describe(access, user, membershipRepository.save(membership));
    }

    /**
     * Apartman yöneticisi yalnızca kendi apartmanından başka yerde kaydı olmayan sakinlere şifre verebilir.
     * Aksi halde başka bir yöneticinin veya başka apartmandaki birinin hesabını ele geçirebilirdi.
     */
    @Transactional(readOnly = true)
    public void requirePasswordReset(BuildingAccess access, Long id) {
        AppUser user = appUserRepository.findById(id).orElseThrow(() -> notFound(id));
        if (!canResetPassword(access, user)) {
            throw new ForbiddenException("Bu kişinin şifresini yalnızca genel yönetici yenileyebilir.");
        }
    }

    private boolean canResetPassword(BuildingAccess access, AppUser user) {
        if (access.isAdmin()) {
            return true;
        }
        List<Membership> memberships = membershipRepository.findAllByUserId(user.getId());
        return user.getRole() != UserRole.ADMIN && memberships.size() == 1
                && memberships.get(0).getBuilding().getId().equals(access.buildingId())
                && memberships.get(0).isApproved() && !memberships.get(0).isManager();
    }

    private Membership findMembership(BuildingAccess access, AppUser user) {
        return membershipRepository.findByUserIdAndBuildingId(user.getId(), access.buildingId()).orElseGet(() -> {
            if (user.getRole() != UserRole.ADMIN) {
                throw notFound(user.getId());
            }
            return Membership.builder().user(user).building(access.building()).approved(true).build();
        });
    }

    private MemberResponse describe(BuildingAccess access, AppUser user, Membership membership) {
        return new MemberResponse(user.getId(), user.getFullName(), user.getEmail(), roleOf(user, membership),
                membership == null ? null : membership.getApartmentNo(), membership == null || membership.isApproved(),
                canResetPassword(access, user));
    }

    private static MemberRole roleOf(AppUser user, Membership membership) {
        if (user.getRole() == UserRole.ADMIN) {
            return MemberRole.ADMIN;
        }
        return membership.isManager() ? MemberRole.MANAGER : MemberRole.RESIDENT;
    }

    private AppUser findForUpdate(Long id) {
        return appUserRepository.findWithLockById(id).orElseThrow(() -> notFound(id));
    }

    private static ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Kullanıcı bulunamadı: " + id);
    }
}
