package com.example.ays.service;

import com.example.ays.entity.AppUser;
import com.example.ays.enums.UserRole;
import com.example.ays.exception.ForbiddenException;
import com.example.ays.exception.UnauthorizedException;
import com.example.ays.repository.AuthTokenRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;

@Service
public class CurrentUserService {

    private static final String BEARER = "Bearer ";

    private final AuthTokenRepository authTokenRepository;
    private final Duration sessionMaxAge;

    public CurrentUserService(AuthTokenRepository authTokenRepository,
                              @Value("${ays.session.max-age}") Duration sessionMaxAge) {
        this.authTokenRepository = authTokenRepository;
        this.sessionMaxAge = sessionMaxAge;
    }

    @Transactional(readOnly = true)
    public AppUser fromAuthorization(String authorization) {
        LocalDateTime oldestValid = oldestValidSession();
        return authTokenRepository.findByToken(SecureTokens.hash(tokenOf(authorization)))
                .filter(token -> token.getCreatedAt().isAfter(oldestValid))
                .orElseThrow(() -> new UnauthorizedException("Oturumunuz geçersiz veya süresi dolmuş. Lütfen tekrar giriş yapın."))
                .getUser();
    }

    LocalDateTime oldestValidSession() {
        return LocalDateTime.now().minus(sessionMaxAge);
    }

    public String tokenOf(String authorization) {
        if (authorization == null || !authorization.startsWith(BEARER)) {
            throw new UnauthorizedException("Oturum açmanız gerekiyor.");
        }
        return authorization.substring(BEARER.length());
    }

    public boolean isAdmin(AppUser user) {
        return user.getRole() == UserRole.ADMIN;
    }

    public void requireAdmin(AppUser user) {
        if (!isAdmin(user)) {
            throw new ForbiddenException("Bu işlem için yönetici yetkisi gerekiyor.");
        }
    }
}
