package com.example.ays.exception;

import lombok.Getter;

import java.time.Duration;

@Getter
public class TooManyRequestsException extends RuntimeException {

    private final long retryAfterSeconds;

    public TooManyRequestsException(Duration retryAfter) {
        super("Çok fazla deneme yaptınız. Lütfen " + (retryAfter.toSeconds() / 60 + 1) + " dakika sonra tekrar deneyin.");
        this.retryAfterSeconds = retryAfter.toSeconds() + 1;
    }
}
