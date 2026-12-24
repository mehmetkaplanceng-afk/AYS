package com.example.ays.service;

import com.example.ays.dto.DuesCreateRequest;
import com.example.ays.dto.DuesPayRequest;
import com.example.ays.entity.AppUser;
import com.example.ays.entity.Dues;
import com.example.ays.enums.PaymentStatus;
import com.example.ays.enums.TransactionType;
import com.example.ays.exception.ConflictException;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.DuesRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class DuesService {

    private static final Locale TURKISH = Locale.forLanguageTag("tr-TR");

    private final DuesRepository duesRepository;
    private final LedgerService ledgerService;

    @Transactional(readOnly = true)
    public List<Dues> findAll(AppUser user) {
        return duesRepository.findAll();
    }

    @Transactional
    public Dues create(DuesCreateRequest request, AppUser user) {
        Dues dues = Dues.builder()
                .apartmentNo(request.getApartmentNo())
                .amount(request.getAmount())
                .dueDate(request.getDueDate())
                .status(PaymentStatus.UNPAID)
                .owner(user)
                .build();
        return duesRepository.save(dues);
    }

    @Transactional
    public Dues payDues(Long duesId, DuesPayRequest request) {
        Dues dues = findForUpdate(duesId);
        if (dues.getStatus() == PaymentStatus.PAID) {
            return dues;
        }
        return markAsPaid(dues, request.getBankAccountId());
    }

    /** Tek bir ödemeyle birden fazla aidatı kapatır; aidatların toplamı ödenen tutara eşit olmalıdır. */
    @Transactional
    public void payTogether(BigDecimal paidAmount, List<Long> duesIds, Long bankAccountId) {
        // Kilitler hep aynı sırayla alınır; aksi halde eş zamanlı iki onay birbirini kilitleyebilir.
        List<Dues> selected = duesIds.stream().distinct().sorted().map(this::findForUpdate).toList();

        for (Dues dues : selected) {
            if (dues.getStatus() == PaymentStatus.PAID) {
                throw new ConflictException("Bu aidat zaten ödenmiş: " + dues.getApartmentNo());
            }
        }

        BigDecimal total = selected.stream().map(Dues::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (total.compareTo(paidAmount) != 0) {
            throw new IllegalArgumentException(String.format(TURKISH,
                    "Seçilen aidatların toplamı (%,.2f ₺) bildirilen tutara (%,.2f ₺) eşit olmalı.", total, paidAmount));
        }

        selected.forEach(dues -> markAsPaid(dues, bankAccountId));
    }

    /** Ödenmiş bir aidat silinirse tahsil edilen tutar hesaptan geri düşülür. */
    @Transactional
    public void delete(Long id) {
        Dues dues = findForUpdate(id);
        if (dues.getStatus() == PaymentStatus.PAID) {
            ledgerService.reverse(dues.getBankTransaction());
        }
        duesRepository.delete(dues);
    }

    private Dues markAsPaid(Dues dues, Long bankAccountId) {
        dues.setBankTransaction(ledgerService.recordTransaction(
                bankAccountId, TransactionType.INCOME, dues.getAmount(), "Aidat ödemesi - Daire: " + dues.getApartmentNo()));
        dues.setStatus(PaymentStatus.PAID);
        return duesRepository.save(dues);
    }

    private Dues findForUpdate(Long id) {
        return duesRepository.findWithLockById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Aidat bulunamadı: " + id));
    }
}
