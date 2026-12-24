package com.example.ays.service;

import com.example.ays.dto.DuesCreateRequest;
import com.example.ays.dto.DuesPayRequest;
import com.example.ays.entity.AppUser;
import com.example.ays.entity.Dues;
import com.example.ays.enums.PaymentStatus;
import com.example.ays.enums.TransactionType;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.DuesRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class DuesService {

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
