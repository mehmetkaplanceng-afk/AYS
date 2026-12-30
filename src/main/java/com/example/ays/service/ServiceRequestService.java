package com.example.ays.service;

import com.example.ays.dto.ServiceRequestCreateRequest;
import com.example.ays.dto.ServiceRequestUpdateRequest;
import com.example.ays.entity.ServiceRequest;
import com.example.ays.enums.RequestStatus;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.ServiceRequestRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ServiceRequestService {

    private final ServiceRequestRepository serviceRequestRepository;
    private final PushService pushService;

    /** Yönetici apartmandaki bütün talepleri, sakin yalnızca kendininkileri görür. */
    @Transactional(readOnly = true)
    public List<ServiceRequest> findAll(BuildingAccess access) {
        return access.isManager()
                ? serviceRequestRepository.findAllByBuildingIdOrderByCreatedAtDesc(access.buildingId())
                : serviceRequestRepository.findAllByBuildingIdAndUserIdOrderByCreatedAtDesc(access.buildingId(), access.user().getId());
    }

    @Transactional
    public ServiceRequest create(BuildingAccess access, ServiceRequestCreateRequest request) {
        LocalDateTime now = LocalDateTime.now();
        if (!access.isManager()) {
            pushService.sendToManagers(access.building(), "Yeni talep: " + request.getTitle().trim(),
                    access.user().getFullName() + " bir talep oluşturdu.", "talepler");
        }
        return serviceRequestRepository.save(ServiceRequest.builder()
                .building(access.building())
                .user(access.user())
                .senderName(access.user().getFullName())
                .apartmentNo(access.apartmentNo())
                .title(request.getTitle().trim())
                .description(request.getDescription().trim())
                .status(RequestStatus.OPEN)
                .createdAt(now)
                .updatedAt(now)
                .build());
    }

    @Transactional
    public ServiceRequest update(BuildingAccess access, Long id, ServiceRequestUpdateRequest request) {
        ServiceRequest serviceRequest = serviceRequestRepository.findByIdAndBuildingId(id, access.buildingId())
                .orElseThrow(() -> new ResourceNotFoundException("Talep bulunamadı: " + id));
        serviceRequest.setStatus(request.getStatus());
        serviceRequest.setReply(request.getReply() == null || request.getReply().isBlank() ? null : request.getReply().trim());
        serviceRequest.setUpdatedAt(LocalDateTime.now());
        if (!serviceRequest.getUser().getId().equals(access.user().getId())) {
            pushService.send(List.of(serviceRequest.getUser().getId()), access.building(), "Talebiniz güncellendi",
                    serviceRequest.getTitle() + ": " + switch (serviceRequest.getStatus()) {
                        case OPEN -> "yeniden açıldı.";
                        case IN_PROGRESS -> "üzerinde çalışılıyor.";
                        case DONE -> "çözüldü.";
                    }, "talepler");
        }
        return serviceRequestRepository.save(serviceRequest);
    }
}
