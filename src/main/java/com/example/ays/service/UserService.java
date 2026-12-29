package com.example.ays.service;

import com.example.ays.entity.AppUser;
import com.example.ays.enums.UserRole;
import com.example.ays.exception.ConflictException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.AppUserRepository;
import com.example.ays.repository.AuthTokenRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class UserService {

    private final AppUserRepository appUserRepository;
    private final AuthTokenRepository authTokenRepository;

    @Transactional(readOnly = true)
    public List<AppUser> findAll() {
        return appUserRepository.findAllByOrderByFullName();
    }

    @Transactional
    public AppUser assignApartment(Long id, String apartmentNo) {
        AppUser user = appUserRepository.findWithLockById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Kullanıcı bulunamadı: " + id));
        user.setApartmentNo(apartmentNo == null || apartmentNo.isBlank() ? null : apartmentNo.trim());
        return appUserRepository.save(user);
    }

    /** Rolü değişen kullanıcının oturumları kapatılır; yeni yetkisi tekrar giriş yapınca geçerli olur. */
    @Transactional
    public AppUser changeRole(Long id, UserRole role) {
        // Yönetici satırları kilitlenir; iki yönetici aynı anda birbirinin yetkisini alıp sistemi yöneticisiz bırakamaz.
        List<AppUser> admins = appUserRepository.findWithLockByRole(UserRole.ADMIN);
        AppUser user = appUserRepository.findWithLockById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Kullanıcı bulunamadı: " + id));

        if (user.getRole() == role) {
            return user;
        }
        if (role == UserRole.USER && admins.size() == 1) {
            throw new ConflictException("Sistemde en az bir yönetici kalmalı.");
        }

        user.setRole(role);
        authTokenRepository.deleteByUserId(id);
        return appUserRepository.save(user);
    }
}
