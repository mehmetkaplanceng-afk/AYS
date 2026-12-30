package com.example.ays.controller;

import com.example.ays.dto.PushKeyResponse;
import com.example.ays.dto.PushSubscribeRequest;
import com.example.ays.dto.PushUnsubscribeRequest;
import com.example.ays.service.BuildingAccess;
import com.example.ays.service.CurrentUserService;
import com.example.ays.service.PushService;
import com.example.ays.service.RateLimiter;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.List;

@RestController
@RequestMapping("/api/push")
@RequiredArgsConstructor
public class PushController {

    private final PushService pushService;
    private final CurrentUserService currentUserService;
    private final RateLimiter rateLimiter;

    @GetMapping("/key")
    public PushKeyResponse key(@RequestHeader("Authorization") String authorization) {
        currentUserService.fromAuthorization(authorization);
        return new PushKeyResponse(pushService.publicKey());
    }

    @PostMapping("/subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void subscribe(@RequestHeader("Authorization") String authorization, @Valid @RequestBody PushSubscribeRequest request) {
        pushService.subscribe(currentUserService.fromAuthorization(authorization), request);
    }

    /** Bildirimlerin çalıştığını görmek için kişinin kendi cihazlarına gönderilir. */
    @PostMapping("/test")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void test(BuildingAccess access) {
        rateLimiter.acquire("push-test:" + access.user().getId(), 5, Duration.ofMinutes(5));
        pushService.send(List.of(access.user().getId()), access.building(), "Bildirimler çalışıyor",
                "Yeni gelişmeler bu cihaza böyle gelecek.", "ayarlar");
    }

    @DeleteMapping("/subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unsubscribe(@RequestHeader("Authorization") String authorization, @Valid @RequestBody PushUnsubscribeRequest request) {
        pushService.unsubscribe(currentUserService.fromAuthorization(authorization), request.endpoint());
    }
}
