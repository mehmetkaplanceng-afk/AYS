package com.example.ays.config;

import com.example.ays.exception.UnauthorizedException;
import com.example.ays.service.CurrentUserService;
import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Component
@Order(1)
@RequiredArgsConstructor
public class SwaggerAuthFilter implements Filter {

    private final CurrentUserService currentUserService;

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {

        HttpServletRequest req = (HttpServletRequest) request;

        // getRequestURI() adresi istemcinin yazdığı gibi verir; "/%763/api-docs" gibi kodlanmış
        // yollar filtreyi atlatırdı. getServletPath() çözülmüş ve sadeleştirilmiş yolu verir.
        String path = req.getServletPath();
        boolean apiDocs = path.startsWith("/swagger-ui") || path.startsWith("/v3/api-docs");

        if (apiDocs && !isAdmin(req)) {
            ((HttpServletResponse) response).sendError(HttpServletResponse.SC_FORBIDDEN,
                    "Access Denied: Admin role required for API Docs");
            return;
        }

        chain.doFilter(request, response);
    }

    private boolean isAdmin(HttpServletRequest request) {
        try {
            return currentUserService.isAdmin(currentUserService.fromAuthorization(authorizationOf(request)));
        } catch (UnauthorizedException e) {
            return false;
        }
    }

    private String authorizationOf(HttpServletRequest request) {
        if (request.getCookies() != null) {
            for (Cookie cookie : request.getCookies()) {
                if ("ays_token".equals(cookie.getName())) {
                    return "Bearer " + cookie.getValue();
                }
            }
        }
        return request.getHeader(HttpHeaders.AUTHORIZATION);
    }
}
