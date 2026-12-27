package com.example.ays.service;

import com.example.ays.exception.TooManyRequestsException;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Belirli bir sürede yapılabilecek deneme sayısını sınırlar. Sayaçlar bellektedir, yeniden başlatınca sıfırlanır. */
@Component
public class RateLimiter {

    private static final int CLEANUP_THRESHOLD = 10_000;

    private record Window(int count, Instant endsAt) {
    }

    private final Map<String, Window> windows = new ConcurrentHashMap<>();

    /** Bir deneme hakkı kullanır; hak kalmadıysa {@link TooManyRequestsException} fırlatır. */
    public void acquire(String key, int limit, Duration period) {
        Instant now = Instant.now();
        if (windows.size() > CLEANUP_THRESHOLD) {
            windows.values().removeIf(window -> !window.endsAt().isAfter(now));
        }
        Window window = windows.compute(key, (k, current) ->
                current == null || !current.endsAt().isAfter(now)
                        ? new Window(1, now.plus(period))
                        : new Window(Math.min(current.count(), limit) + 1, current.endsAt()));
        if (window.count() > limit) {
            throw new TooManyRequestsException(Duration.between(now, window.endsAt()));
        }
    }

    /** Başarılı olan denemenin hakkını geri verir. */
    public void release(String key) {
        windows.computeIfPresent(key, (k, window) ->
                window.count() <= 1 ? null : new Window(window.count() - 1, window.endsAt()));
    }

    public void reset(String key) {
        windows.remove(key);
    }

    public void resetAll() {
        windows.clear();
    }
}
