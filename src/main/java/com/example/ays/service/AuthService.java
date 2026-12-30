package com.example.ays.service;

import com.example.ays.repository.BuildingRepository;
import com.example.ays.entity.Building;
import com.example.ays.dto.AuthResponse;
import com.example.ays.dto.LoginRequest;
import com.example.ays.dto.PasswordChangeRequest;
import com.example.ays.dto.RegisterRequest;
import com.example.ays.entity.AppUser;
import com.example.ays.entity.AuthToken;
import com.example.ays.enums.UserRole;
import com.example.ays.exception.ConflictException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.exception.UnauthorizedException;
import com.example.ays.repository.AppUserRepository;
import com.example.ays.repository.AuthTokenRepository;
import com.example.ays.repository.PasswordResetTokenRepository;
import com.example.ays.repository.PushSubscriptionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class AuthService {

    private static final Duration LOGIN_PERIOD = Duration.ofMinutes(15);
    private static final int MAX_FAILURES_PER_ACCOUNT = 5;
    private static final int MAX_FAILURES_PER_IP = 30;

    private final AppUserRepository appUserRepository;
    private final AuthTokenRepository authTokenRepository;
    private final PasswordResetTokenRepository resetTokenRepository;
    private final PushSubscriptionRepository pushSubscriptions;
    private final CurrentUserService currentUserService;
    private final RateLimiter rateLimiter;
    private final BuildingRepository buildingRepository;
    private final BuildingService buildingService;
    private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final String unknownUserHash = passwordEncoder.encode("kayitli-olmayan-kullanici");

    @Transactional
    public AuthResponse register(RegisterRequest request, String clientIp) {
        rateLimiter.acquire("register:" + clientIp, 10, Duration.ofHours(1));
        String email = normalize(request.getEmail());
        if (appUserRepository.existsByEmail(email) || !appUserRepository.findByEmailIgnoreCase(email).isEmpty()) {
            throw new ConflictException("Bu e-posta adresi zaten kayıtlı.");
        }

        UserRole role = appUserRepository.count() == 0 ? UserRole.ADMIN : UserRole.USER;
        AppUser user = appUserRepository.save(AppUser.builder()
                .fullName(request.getFullName())
                .email(email)
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .role(role)
                .build());
        if (role == UserRole.ADMIN) {
            buildingRepository.save(Building.builder().name(BuildingUpgrade.DEFAULT_NAME).build());
        } else if (request.getBuildingId() != null) {
            if (request.getApartmentNo() == null || request.getApartmentNo().isBlank()) {
                throw new IllegalArgumentException("Dairenizi yazın.");
            }
            buildingService.requestToJoin(user, request.getBuildingId(), request.getApartmentNo());
        }
        return createToken(user);
    }

    @Transactional
    public AuthResponse login(LoginRequest request, String clientIp) {
        String ipKey = "login-ip:" + clientIp;
        String accountKey = "login:" + clientIp + ":" + normalize(request.getEmail());
        rateLimiter.acquire(accountKey, MAX_FAILURES_PER_ACCOUNT, LOGIN_PERIOD);
        rateLimiter.acquire(ipKey, MAX_FAILURES_PER_IP, LOGIN_PERIOD);

        Optional<AppUser> user = findByEmail(request.getEmail());
        // Kayıtlı olmayan adreste de özet hesaplanır; yanıt süresinden kimin kayıtlı olduğu anlaşılmaz
        String passwordHash = user.map(AppUser::getPasswordHash).orElse(unknownUserHash);
        if (!passwordEncoder.matches(request.getPassword(), passwordHash) || user.isEmpty()) {
            throw new UnauthorizedException("E-posta veya şifre hatalı.");
        }

        rateLimiter.reset(accountKey);
        rateLimiter.release(ipKey);
        return createToken(user.get());
    }

    /**
     * Türkçe sistemde veritabanı "I" ile "i" harfini eşleştirmez; bu yüzden adresler dilden bağımsız olarak
     * küçük harfe çevrilip saklanır.
     */
    private static String normalize(String email) {
        return email.toLowerCase(Locale.ROOT);
    }

    /** Eski kayıtlar küçük harfe çevrilmemiş olabilir; önce yazılan, sonra küçük harfli adres aranır. */
    @Transactional(readOnly = true)
    public Optional<AppUser> findByEmail(String email) {
        return appUserRepository.findByEmail(email).or(() -> appUserRepository.findByEmail(normalize(email))).or(() -> {
            List<AppUser> matches = appUserRepository.findByEmailIgnoreCase(email);
            return matches.size() == 1 ? Optional.of(matches.get(0)) : Optional.empty();
        });
    }

    @Transactional
    public void logout(String authorization) {
        authTokenRepository.deleteByToken(SecureTokens.hash(currentUserService.tokenOf(authorization)));
    }

    @Transactional
    public AuthResponse changePassword(Long userId, PasswordChangeRequest request) {
        String attemptKey = "password:" + userId;
        rateLimiter.acquire(attemptKey, MAX_FAILURES_PER_ACCOUNT, LOGIN_PERIOD);
        AppUser user = findForUpdate(userId);
        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw new IllegalArgumentException("Mevcut şifre hatalı.");
        }
        rateLimiter.reset(attemptKey);
        setPassword(user, request.getNewPassword());
        return createToken(user);
    }

    @Transactional
    public AppUser resetPassword(Long userId, String newPassword) {
        AppUser user = findForUpdate(userId);
        setPassword(user, newPassword);
        return user;
    }

    /** Şifresi değişen kullanıcının bütün oturumları kapatılır, bekleyen sıfırlama bağlantısı geçersiz olur. */
    private void setPassword(AppUser user, String newPassword) {
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        appUserRepository.save(user);
        authTokenRepository.deleteByUserId(user.getId());
        resetTokenRepository.deleteAllOfUser(user.getId());
        // Açık kalan cihaz, tekrar giriş yapana kadar bildirim de almaz
        pushSubscriptions.deleteAllOfUser(user.getId());
    }

    private AppUser findForUpdate(Long userId) {
        return appUserRepository.findWithLockById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Kullanıcı bulunamadı: " + userId));
    }

    AuthResponse createToken(AppUser user) {
        String token = SecureTokens.create();
        authTokenRepository.deleteCreatedBefore(currentUserService.oldestValidSession());
        authTokenRepository.save(AuthToken.builder()
                .token(SecureTokens.hash(token))
                .user(user)
                .createdAt(LocalDateTime.now())
                .build());

        return AuthResponse.builder()
                .token(token)
                .userId(user.getId())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .role(user.getRole())
                .build();
    }
}
