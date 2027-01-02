package com.example.ays.service;

import com.example.ays.dto.ReminderResponse;
import com.example.ays.entity.Building;
import com.example.ays.entity.Dues;
import com.example.ays.entity.Membership;
import com.example.ays.enums.PaymentStatus;
import com.example.ays.repository.BuildingRepository;
import com.example.ays.repository.DuesRepository;
import com.example.ays.repository.MembershipRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/** Son ödeme günü yaklaşan ve geciken aidatlar için dairede kayıtlı kişilere e-posta ve telefon bildirimi gönderir. */
@Service
@RequiredArgsConstructor
public class ReminderService {

    static final int DAYS_BEFORE = 3;
    static final int REPEAT_AFTER_DAYS = 7;
    private static final LocalTime EARLIEST = LocalTime.of(9, 0);
    private static final LocalTime LATEST = LocalTime.of(20, 0);
    private static final Locale TURKISH = Locale.forLanguageTag("tr-TR");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMMM yyyy", TURKISH);

    private final BuildingRepository buildingRepository;
    private final MembershipRepository membershipRepository;
    private final DuesRepository duesRepository;
    private final MailQueue mailQueue;
    private final PushService pushService;
    private final PaymentNotificationService notificationService;
    private final TransactionTemplate transaction;

    /** Bilgisayar her gün aynı saatte açık olmayabilir; bu yüzden saat başı bakılır, gece e-posta gönderilmez. */
    @Scheduled(initialDelayString = "${ays.reminders.initial-delay}", fixedDelayString = "${ays.reminders.interval}")
    public void sendScheduled() {
        LocalTime now = LocalTime.now();
        if (now.isBefore(EARLIEST) || now.isAfter(LATEST)) {
            return;
        }
        sendDue(LocalDate.now());
    }

    public void sendDue(LocalDate today) {
        buildingRepository.findAll().stream().filter(Building::isRemindersEnabled)
                .forEach(building -> send(building, dues -> isDue(dues, today), today));
    }

    /** Yöneticinin isteğiyle geciken aidatları hatırlatır; aynı aidat için günde bir kez gönderilir. */
    public ReminderResponse sendOverdue(BuildingAccess access) {
        if (membershipRepository.findAllByBuildingId(access.buildingId()).stream().noneMatch(m -> pushService.hasDevice(m.getUser().getId()))) {
            mailQueue.requireEnabled();
        }
        LocalDate today = LocalDate.now();
        return send(access.building(), dues -> dues.getDueDate().isBefore(today) && !today.equals(dues.getRemindedAt()), today);
    }

    private static boolean isDue(Dues dues, LocalDate today) {
        LocalDate last = dues.getRemindedAt();
        return dues.getDueDate().isBefore(today)
                ? last == null || !last.isAfter(today.minusDays(REPEAT_AFTER_DAYS))
                : last == null && !dues.getDueDate().isAfter(today.plusDays(DAYS_BEFORE));
    }

    private void markReminded(List<Long> ids, LocalDate today) {
        transaction.executeWithoutResult(status -> duesRepository.markReminded(ids, today));
    }

    /** Tutar kilit ekranında görünmesin diye bildirime yazılmaz. */
    private static String summary(List<Dues> dues) {
        return dues.size() == 1 ? "Son ödeme tarihi " + dues.get(0).getDueDate().format(DATE) + " olan aidatınız ödenmemiş görünüyor."
                : dues.size() + " aidatınız ödenmemiş görünüyor.";
    }

    private ReminderResponse send(Building building, Predicate<Dues> filter, LocalDate today) {
        boolean mailEnabled = mailQueue.isEnabled();
        // Ödediğini bildiren sakine, yönetim daha bakmadan hatırlatma gitmez
        Set<Long> reported = notificationService.reportedDues(building.getId());
        Map<String, List<Dues>> byApartment = duesRepository.findAllByBuildingId(building.getId()).stream()
                .filter(dues -> dues.getStatus() == PaymentStatus.UNPAID && !reported.contains(dues.getId())).filter(filter)
                .sorted(Comparator.comparing(Dues::getDueDate))
                .collect(Collectors.groupingBy(dues -> ApartmentService.key(dues.getApartmentNo()), TreeMap::new, Collectors.toList()));
        List<Membership> members = membershipRepository.findAllByBuildingId(building.getId()).stream()
                .filter(m -> m.isApproved() && m.getApartmentNo() != null)
                .filter(m -> mailEnabled || pushService.hasDevice(m.getUser().getId())).toList();
        int apartments = 0;
        for (Map.Entry<String, List<Dues>> entry : byApartment.entrySet()) {
            List<Membership> recipients = members.stream()
                    .filter(m -> ApartmentService.key(m.getApartmentNo()).equals(entry.getKey())).toList();
            if (recipients.isEmpty()) {
                continue;
            }
            apartments++;
            List<Long> ids = entry.getValue().stream().map(Dues::getId).toList();
            pushService.send(recipients.stream().map(m -> m.getUser().getId()).toList(), building,
                    "Aidat hatırlatması", summary(entry.getValue()), "aidatlar");
            if (!mailEnabled) {
                markReminded(ids, today);
                continue;
            }
            for (Membership recipient : recipients) {
                mailQueue.send(recipient.getUser().getEmail(), building.getName() + " aidat hatırlatması",
                        text(building, recipient, entry.getValue(), today),
                        () -> markReminded(ids, today));
            }
        }
        return new ReminderResponse(apartments, byApartment.size() - apartments);
    }

    private String text(Building building, Membership recipient, List<Dues> dues, LocalDate today) {
        String lines = dues.stream().map(d -> String.format(TURKISH, "- %s: %,.2f ₺ (%s)", d.getDueDate().format(DATE),
                d.getAmount(), d.getDueDate().isBefore(today) ? "gecikti" : "yaklaşıyor")).collect(Collectors.joining("\n"));
        BigDecimal total = dues.stream().map(Dues::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        return """
                Merhaba %s,

                %s, %s için ödenmemiş aidatlar:

                %s

                Toplam: %s

                Ödediyseniz AYS'de "Ödeme bildir" ile yönetime haber verebilirsiniz:
                %s
                """.formatted(recipient.getUser().getFullName(), building.getName(), recipient.getApartmentNo(), lines,
                String.format(TURKISH, "%,.2f ₺", total), mailQueue.baseUrl());
    }
}
