package com.example.ays.service;

import com.example.ays.dto.AnnouncementResponse;
import com.example.ays.dto.AnnouncementSaveRequest;
import com.example.ays.entity.Announcement;
import com.example.ays.entity.Membership;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.AnnouncementRepository;
import com.example.ays.repository.MembershipRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AnnouncementService {

    private final AnnouncementRepository announcementRepository;
    private final MembershipRepository membershipRepository;
    private final MailQueue mailQueue;
    private final PushService pushService;

    @Transactional(readOnly = true)
    public List<AnnouncementResponse> findAll(BuildingAccess access) {
        Membership membership = access.membership();
        LocalDateTime seenAt = membership == null ? null : membership.getAnnouncementsSeenAt();
        return announcementRepository.findAllByBuildingIdOrderByPinnedDescCreatedAtDesc(access.buildingId()).stream()
                .map(a -> describe(a, !access.isManager() && (seenAt == null || a.getCreatedAt().isAfter(seenAt)))).toList();
    }

    @Transactional
    public AnnouncementResponse create(BuildingAccess access, AnnouncementSaveRequest request) {
        if (request.isSendEmail()) {
            mailQueue.requireEnabled();
        }
        Announcement announcement = announcementRepository.save(Announcement.builder()
                .building(access.building())
                .title(request.getTitle().trim())
                .body(request.getBody().trim())
                .pinned(request.isPinned())
                .authorName(access.user().getFullName())
                .createdAt(LocalDateTime.now())
                .build());
        List<Membership> recipients = membershipRepository.findAllByBuildingId(access.buildingId()).stream()
                .filter(m -> m.isApproved() && !m.getUser().getId().equals(access.user().getId())).toList();
        pushService.send(recipients.stream().map(m -> m.getUser().getId()).toList(), access.building(),
                announcement.getTitle(), announcement.getBody(), "duyurular");
        if (request.isSendEmail()) {
            recipients.forEach(m -> mailQueue.send(m.getUser().getEmail(), access.building().getName() + ": " + announcement.getTitle(),
                            announcement.getBody() + "\n\n" + announcement.getAuthorName() + "\n" + mailQueue.baseUrl(), () -> { }));
        }
        return describe(announcement, false);
    }

    @Transactional
    public AnnouncementResponse update(BuildingAccess access, Long id, AnnouncementSaveRequest request) {
        Announcement announcement = find(access, id);
        announcement.setTitle(request.getTitle().trim());
        announcement.setBody(request.getBody().trim());
        announcement.setPinned(request.isPinned());
        return describe(announcementRepository.save(announcement), false);
    }

    @Transactional
    public void delete(BuildingAccess access, Long id) {
        announcementRepository.delete(find(access, id));
    }

    @Transactional
    public void markSeen(BuildingAccess access) {
        if (access.membership() != null) {
            membershipRepository.findById(access.membership().getId())
                    .ifPresent(membership -> membership.setAnnouncementsSeenAt(LocalDateTime.now()));
        }
    }

    private Announcement find(BuildingAccess access, Long id) {
        return announcementRepository.findByIdAndBuildingId(id, access.buildingId())
                .orElseThrow(() -> new ResourceNotFoundException("Duyuru bulunamadı: " + id));
    }

    private static AnnouncementResponse describe(Announcement a, boolean unread) {
        return new AnnouncementResponse(a.getId(), a.getTitle(), a.getBody(), a.isPinned(), a.getAuthorName(), a.getCreatedAt(), unread);
    }
}
