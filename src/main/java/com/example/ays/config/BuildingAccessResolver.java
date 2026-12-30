package com.example.ays.config;

import com.example.ays.service.BuildingAccess;
import com.example.ays.service.BuildingAccessService;
import com.example.ays.service.CurrentUserService;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.utils.SpringDocUtils;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.List;

/** Denetleyicilerdeki {@link BuildingAccess} parametresini oturumdan ve {@code X-Building-Id} başlığından doldurur. */
@Configuration
@RequiredArgsConstructor
public class BuildingAccessResolver implements WebMvcConfigurer, HandlerMethodArgumentResolver {

    public static final String BUILDING_HEADER = "X-Building-Id";

    static {
        SpringDocUtils.getConfig().addRequestWrapperToIgnore(BuildingAccess.class);
    }

    private final CurrentUserService currentUserService;
    private final BuildingAccessService buildingAccessService;

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(this);
    }

    @Override
    public boolean supportsParameter(MethodParameter parameter) {
        return parameter.getParameterType() == BuildingAccess.class;
    }

    @Override
    public BuildingAccess resolveArgument(MethodParameter parameter, ModelAndViewContainer container,
                                          NativeWebRequest request, WebDataBinderFactory binderFactory) {
        return buildingAccessService.resolve(
                currentUserService.fromAuthorization(request.getHeader(HttpHeaders.AUTHORIZATION)),
                buildingId(request.getHeader(BUILDING_HEADER)));
    }

    private static Long buildingId(String header) {
        if (header == null || header.isBlank()) {
            return null;
        }
        try {
            return Long.valueOf(header.trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Apartman numarası geçersiz.");
        }
    }
}
