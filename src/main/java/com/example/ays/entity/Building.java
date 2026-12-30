package com.example.ays.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "buildings")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Building {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    private String address;

    /** Daire planında bir katta gösterilen daire sayısı; boşsa plan katlara ayrılmaz. */
    private Integer unitsPerFloor;

    /** Son ödeme günü yaklaşan ve geciken aidatlar için sakinlere e-posta gider. */
    @Column(nullable = false)
    private boolean remindersEnabled;
}
