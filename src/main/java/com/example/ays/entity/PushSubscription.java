package com.example.ays.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Bildirim almayı açan bir telefon veya tarayıcı. Adresi tarayıcının üreticisi verir. */
@Entity
@Table(name = "push_subscriptions")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PushSubscription {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private AppUser user;

    @Column(nullable = false, unique = true, length = 1000)
    private String endpoint;

    /** Bildirimi yalnızca o cihazın açabilmesi için cihazın verdiği anahtarlar. */
    @Column(nullable = false, length = 100)
    private String p256dh;

    @Column(nullable = false, length = 40)
    private String auth;

    @Column(nullable = false)
    private LocalDateTime createdAt;
}
