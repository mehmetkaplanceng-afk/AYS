package com.example.ays.service;

import com.example.ays.entity.AppUser;
import com.example.ays.entity.Building;
import com.example.ays.entity.Dues;
import com.example.ays.entity.Membership;
import com.example.ays.repository.AppUserRepository;
import com.example.ays.repository.BankAccountRepository;
import com.example.ays.repository.BuildingRepository;
import com.example.ays.repository.DuesRepository;
import com.example.ays.repository.ExpenseRepository;
import com.example.ays.repository.MembershipRepository;
import com.example.ays.repository.PaymentNotificationRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Objects;
import java.util.stream.Stream;

/**
 * Tek apartmanlı sürümden kalan kayıtları, sunucu istek almaya başlamadan önce bir apartmana bağlar.
 * Hiçbir kaydı silmez; apartman bir kez oluştuktan sonra bir şey yapmaz.
 */
@Component
@RequiredArgsConstructor
public class BuildingUpgrade implements SmartInitializingSingleton {

    static final String DEFAULT_NAME = "Apartmanım";
    private static final Logger log = LoggerFactory.getLogger(BuildingUpgrade.class);

    private final BuildingRepository buildingRepository;
    private final MembershipRepository membershipRepository;
    private final AppUserRepository appUserRepository;
    private final DuesRepository duesRepository;
    private final ExpenseRepository expenseRepository;
    private final BankAccountRepository bankAccountRepository;
    private final PaymentNotificationRepository paymentNotificationRepository;
    private final ApartmentService apartmentService;
    private final TransactionTemplate transaction;
    private final JdbcTemplate jdbc;

    @Override
    public void afterSingletonsInstantiated() {
        dropGlobalIbanRule();
        transaction.executeWithoutResult(status -> upgrade());
    }

    /**
     * Eski sürümde hesap numarası bütün tabloda tekti; bu yüzden iki apartman aynı kasa numarasını kullanamazdı.
     * Hibernate artık istenmeyen kısıtlamayı kendisi kaldırmaz.
     * Adlar lower() ile karşılaştırılmaz: Türkçe sistemde "IBAN" küçültülünce "ıban" olur.
     */
    private void dropGlobalIbanRule() {
        List<String> names = jdbc.queryForList("""
                select c.constraint_name from information_schema.table_constraints c
                join information_schema.key_column_usage k on k.constraint_name = c.constraint_name
                    and k.table_name = c.table_name and k.table_schema = c.table_schema
                where c.table_schema = schema() and c.table_name in ('BANK_ACCOUNTS', 'bank_accounts') and c.constraint_type = 'UNIQUE'
                group by c.constraint_name having count(*) = 1 and max(k.column_name) in ('IBAN', 'iban')""", String.class);
        names.forEach(name -> jdbc.execute("alter table bank_accounts drop constraint " + name));
    }

    private void upgrade() {
        List<AppUser> users = appUserRepository.findAll();
        if (buildingRepository.count() > 0 || users.isEmpty()) {
            return;
        }
        Building building = buildingRepository.saveAndFlush(Building.builder().name(DEFAULT_NAME).build());
        for (AppUser user : users) {
            membershipRepository.save(Membership.builder()
                    .user(user).building(building).approved(true).apartmentNo(user.getApartmentNo()).build());
        }
        apartmentService.registerAll(building.getId(), Stream.concat(
                duesRepository.findAll().stream().map(Dues::getApartmentNo),
                users.stream().map(AppUser::getApartmentNo).filter(Objects::nonNull)).toList());
        int records = duesRepository.moveToBuilding(building) + expenseRepository.moveToBuilding(building)
                + bankAccountRepository.moveToBuilding(building) + paymentNotificationRepository.moveToBuilding(building);
        log.info("{} kayıt ve {} kişi \"{}\" adlı apartmana bağlandı", records, users.size(), DEFAULT_NAME);
    }
}
