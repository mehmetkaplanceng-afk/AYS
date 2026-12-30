package com.example.ays.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Dosyanın kendisi; belge listesi okunurken yüklenmesin diye ayrı tutulur. */
@Entity
@Table(name = "document_contents")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class DocumentContent {

    /** Belgenin kimliği. */
    @Id
    private Long id;

    @Lob
    @Column(nullable = false, length = 20_000_000)
    private byte[] data;
}
