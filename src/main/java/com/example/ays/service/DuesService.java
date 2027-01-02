package com.example.ays.service;

import java.time.YearMonth;
import java.time.LocalDate;
import java.util.stream.IntStream;
import java.util.stream.Collectors;
import java.util.Set;
import java.util.function.Function;
import com.example.ays.dto.DuesBulkResponse;
import com.example.ays.dto.DuesBulkRequest;
import com.example.ays.repository.BuildingRepository;
import com.example.ays.repository.ApartmentRepository;
import com.example.ays.entity.Apartment;
import com.example.ays.dto.DuesCreateRequest;
import com.example.ays.dto.DuesPayRequest;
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
import java.util.Map;

@Service
@RequiredArgsConstructor
public class DuesService {

    private static final Locale TURKISH = Locale.forLanguageTag("tr-TR");

    private final DuesRepository duesRepository;
    private final LedgerService ledgerService;
    private final ApartmentService apartmentService;
    private final ApartmentRepository apartmentRepository;
    private final BuildingRepository buildingRepository;

    /** Yönetici bütün aidatları, sakin yalnızca kendi dairesininkileri görür. Dairesi atanmamış sakine boş liste döner. */
    @Transactional(readOnly = true)
    public List<Dues> findAll(BuildingAccess access) {
        List<Dues> all = duesRepository.findAllByBuildingId(access.buildingId());
        return access.isManager() ? all : all.stream()
                .filter(dues -> ApartmentService.same(dues.getApartmentNo(), access.apartmentNo())).toList();
    }

    @Transactional
    public Dues create(DuesCreateRequest request, BuildingAccess access) {
        String apartmentNo = apartmentService.register(access.buildingId(), request.getApartmentNo());
        return duesRepository.save(newDues(access, apartmentNo, request.getAmount(), request.getDueDate()));
    }

    /** Bütün dairelere aidat ekler; o ay için zaten aidatı olan daireyi atlar, böylece tekrarlanınca çift kayıt oluşmaz. */
    @Transactional
    public DuesBulkResponse createForAll(DuesBulkRequest request, BuildingAccess access) {
        buildingRepository.findWithLockById(access.buildingId());
        List<Apartment> apartments = apartmentRepository.findAllByBuildingId(access.buildingId());
        if (apartments.isEmpty()) {
            throw new IllegalArgumentException("Önce apartmanın dairelerini ekleyin.");
        }
        Set<String> existing = duesRepository.findAllByBuildingId(access.buildingId()).stream()
                .map(dues -> monthKey(dues.getApartmentNo(), dues.getDueDate())).collect(Collectors.toSet());
        List<Dues> created = IntStream.range(0, request.getMonths()).mapToObj(request.getDueDate()::plusMonths)
                .flatMap(dueDate -> apartments.stream()
                        .filter(apartment -> existing.add(monthKey(apartment.getName(), dueDate)))
                        .map(apartment -> newDues(access, apartment.getName(), request.getAmount(), dueDate)))
                .toList();
        duesRepository.saveAll(created);
        return new DuesBulkResponse(created.size(), apartments.size() * request.getMonths() - created.size());
    }

    private static String monthKey(String apartmentNo, LocalDate dueDate) {
        return YearMonth.from(dueDate) + " " + ApartmentService.key(apartmentNo);
    }

    private static Dues newDues(BuildingAccess access, String apartmentNo, BigDecimal amount, LocalDate dueDate) {
        return Dues.builder()
                .building(access.building())
                .apartmentNo(apartmentNo)
                .amount(amount)
                .dueDate(dueDate)
                .status(PaymentStatus.UNPAID)
                .owner(access.user())
                .build();
    }

    @Transactional
    public Dues payDues(BuildingAccess access, Long duesId, DuesPayRequest request) {
        Dues dues = findForUpdate(access, duesId);
        if (dues.getStatus() == PaymentStatus.PAID) {
            return dues;
        }
        return markAsPaid(dues, request.getBankAccountId());
    }

    /** Tek bir ödemeyle birden fazla aidatı kapatır; aidatların toplamı ödenen tutara eşit olmalıdır. */
    @Transactional
    public void payTogether(BuildingAccess access, BigDecimal paidAmount, List<Long> duesIds, Long bankAccountId) {
        // Kilitler hep aynı sırayla alınır; aksi halde eş zamanlı iki onay birbirini kilitleyebilir.
        List<Dues> selected = duesIds.stream().distinct().sorted().map(id -> findForUpdate(access, id)).toList();

        for (Dues dues : selected) {
            if (dues.getStatus() == PaymentStatus.PAID) {
                throw new ConflictException("Bu aidat zaten ödenmiş: " + dues.getApartmentNo());
            }
        }

        BigDecimal total = selected.stream().map(Dues::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        requireEqual(total, paidAmount);

        selected.forEach(dues -> markAsPaid(dues, bankAccountId));
    }

    /** Yanlış alınan ödemeyi iptal eder; aidat yeniden ödenmemiş olur, tutar hesaptan geri düşülür. */
    @Transactional
    public Dues cancelPayment(BuildingAccess access, Long id) {
        Dues dues = findForUpdate(access, id);
        if (dues.getStatus() != PaymentStatus.PAID) {
            throw new ConflictException("Bu aidat zaten ödenmemiş.");
        }
        ledgerService.reverse(dues.getBankTransaction());
        dues.setBankTransaction(null);
        dues.setStatus(PaymentStatus.UNPAID);
        return duesRepository.save(dues);
    }

    /** Sakinin "ödedim" dediği aidatlar kendi dairesinin olmalı ve bildirilen tutarı tam karşılamalıdır. */
    @Transactional(readOnly = true)
    public void checkReported(BuildingAccess access, List<Long> duesIds, BigDecimal amount) {
        Map<Long, Dues> own = duesRepository.findAllByBuildingId(access.buildingId()).stream()
                .filter(dues -> ApartmentService.same(dues.getApartmentNo(), access.apartmentNo()))
                .collect(Collectors.toMap(Dues::getId, Function.identity()));
        BigDecimal total = BigDecimal.ZERO;
        for (Long id : duesIds) {
            Dues dues = own.get(id);
            if (dues == null) {
                throw new ResourceNotFoundException("Aidat bulunamadı: " + id);
            }
            if (dues.getStatus() == PaymentStatus.PAID) {
                throw new ConflictException("Seçtiğiniz aidatlardan biri zaten ödenmiş.");
            }
            total = total.add(dues.getAmount());
        }
        requireEqual(total, amount);
    }

    private static void requireEqual(BigDecimal total, BigDecimal amount) {
        if (total.compareTo(amount) != 0) {
            throw new IllegalArgumentException(String.format(TURKISH,
                    "Seçilen aidatların toplamı (%,.2f ₺) bildirilen tutara (%,.2f ₺) eşit olmalı.", total, amount));
        }
    }

    /** Ödenmiş bir aidat silinirse tahsil edilen tutar hesaptan geri düşülür. */
    @Transactional
    public void delete(BuildingAccess access, Long id) {
        Dues dues = findForUpdate(access, id);
        if (dues.getStatus() == PaymentStatus.PAID) {
            ledgerService.reverse(dues.getBankTransaction());
        }
        duesRepository.delete(dues);
    }

    private Dues markAsPaid(Dues dues, Long bankAccountId) {
        dues.setBankTransaction(ledgerService.recordTransaction(
                dues.getBuilding().getId(), bankAccountId, TransactionType.INCOME, dues.getAmount(), "Aidat ödemesi - Daire: " + dues.getApartmentNo()));
        dues.setStatus(PaymentStatus.PAID);
        return duesRepository.save(dues);
    }

    private Dues findForUpdate(BuildingAccess access, Long id) {
        return duesRepository.findWithLockByIdAndBuildingId(id, access.buildingId())
                .orElseThrow(() -> new ResourceNotFoundException("Aidat bulunamadı: " + id));
    }
}
