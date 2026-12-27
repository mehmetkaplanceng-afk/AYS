package com.example.ays.service;

import com.example.ays.exception.ServiceUnavailableException;
import com.fasterxml.jackson.annotation.JsonProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;
import java.util.List;

/** Google reCAPTCHA v2 yanıtlarını denetler. */
@Service
public class RecaptchaService {

    private static final Logger log = LoggerFactory.getLogger(RecaptchaService.class);
    private static final int MAX_TOKEN_LENGTH = 8192;

    private record VerifyResponse(boolean success, @JsonProperty("error-codes") List<String> errorCodes) {
    }

    private final boolean allowed;
    private final String verifyUrl;
    private final RestClient client;

    public RecaptchaService(@Value("${ays.recaptcha.enabled}") boolean allowed,
                            @Value("${ays.recaptcha.verify-url}") String verifyUrl) {
        this.allowed = allowed;
        this.verifyUrl = verifyUrl;
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(5));
        this.client = RestClient.builder().requestFactory(requestFactory).build();
    }

    /** Anahtarlar bozulur ve kimse giremezse doğrulama başlangıç ayarıyla kapatılabilir. */
    public boolean isAllowed() {
        return allowed;
    }

    public void verify(String secretKey, String token) {
        if (token == null || token.isBlank() || token.length() > MAX_TOKEN_LENGTH) {
            throw new IllegalArgumentException("Lütfen \"Ben robot değilim\" kutusunu işaretleyin.");
        }
        VerifyResponse response = askGoogle(secretKey, token);
        if (!response.success()) {
            if (response.errorCodes() != null && response.errorCodes().contains("invalid-input-secret")) {
                throw new IllegalArgumentException("reCAPTCHA gizli anahtarı hatalı.");
            }
            throw new IllegalArgumentException("Robot doğrulaması geçersiz veya süresi dolmuş. Kutuyu yeniden işaretleyin.");
        }
    }

    private VerifyResponse askGoogle(String secretKey, String token) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("secret", secretKey);
        form.add("response", token);
        VerifyResponse response = null;
        try {
            response = client.post().uri(verifyUrl)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(VerifyResponse.class);
        } catch (RestClientException e) {
            log.warn("reCAPTCHA sunucusundan yanıt alınamadı", e);
        }
        if (response == null) {
            throw new ServiceUnavailableException("Robot doğrulaması şu anda yapılamıyor. Lütfen biraz sonra tekrar deneyin.");
        }
        return response;
    }
}
