package com.example.ays.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Convert;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.FetchType;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name = "payment_notifications")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaymentNotification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Tek apartmanlı sürümden kalan kayıtlarda, {@code BuildingUpgrade} çalışana kadar boştur. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "building_id")
    @JsonIgnore
    private Building building;

    @ManyToOne
    private AppUser user;

    private BigDecimal amount;
    private String description;
    private LocalDateTime notificationDate;
    private String status; // Bekliyor, Onaylandı, Reddedildi

    /** Sakinin ödediğini bildirdiği aidatlar; seçmediyse boştur. */
    @Convert(converter = IdListConverter.class)
    @Builder.Default
    private List<Long> duesIds = List.of();

    /** Yönetimin sakine yazdığı ret nedeni. */
    private String rejectReason;
}
