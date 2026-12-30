package com.example.ays.service;

import com.example.ays.entity.AppUser;
import com.example.ays.entity.Building;
import com.example.ays.entity.Membership;
import com.example.ays.enums.UserRole;
import com.example.ays.exception.ForbiddenException;

/** Oturumdaki kişinin, isteğin yapıldığı apartmandaki yetkisi. Denetleyicilere parametre olarak gelir. */
public record BuildingAccess(AppUser user, Building building, Membership membership) {

    public Long buildingId() {
        return building.getId();
    }

    public boolean isAdmin() {
        return user.getRole() == UserRole.ADMIN;
    }

    public boolean isManager() {
        return isAdmin() || (membership != null && membership.isManager());
    }

    public String apartmentNo() {
        return membership == null ? null : membership.getApartmentNo();
    }

    public void requireManager() {
        if (!isManager()) {
            throw new ForbiddenException("Bu işlem için yönetici yetkisi gerekiyor.");
        }
    }

    public void requireAdmin() {
        if (!isAdmin()) {
            throw new ForbiddenException("Bu işlemi yalnızca genel yönetici yapabilir.");
        }
    }
}
