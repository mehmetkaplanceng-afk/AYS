package com.example.ays.service;

import com.example.ays.dto.DocumentUpdateRequest;
import com.example.ays.entity.BuildingDocument;
import com.example.ays.entity.DocumentContent;
import com.example.ays.exception.ResourceNotFoundException;
import com.example.ays.repository.BuildingDocumentRepository;
import com.example.ays.repository.DocumentContentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class DocumentService {

    private static final Set<String> ALLOWED = Set.of("pdf", "jpg", "jpeg", "png", "doc", "docx", "xls", "xlsx", "odt", "ods", "txt");

    private final BuildingDocumentRepository documentRepository;
    private final DocumentContentRepository contentRepository;

    public record Download(String fileName, byte[] data) {
    }

    @Transactional(readOnly = true)
    public List<BuildingDocument> findAll(BuildingAccess access) {
        return documentRepository.findAllByBuildingIdOrderByUploadedAtDesc(access.buildingId()).stream()
                .filter(document -> access.isManager() || document.isVisibleToResidents()).toList();
    }

    @Transactional
    public BuildingDocument upload(BuildingAccess access, DocumentUpdateRequest request, MultipartFile file) throws IOException {
        String fileName = fileName(file.getOriginalFilename());
        if (!ALLOWED.contains(fileName.substring(fileName.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT))) {
            throw new IllegalArgumentException("Bu dosya türü yüklenemez. PDF, resim, Word, Excel veya metin dosyası seçin.");
        }
        if (file.isEmpty()) {
            throw new IllegalArgumentException("Seçilen dosya boş.");
        }
        BuildingDocument document = documentRepository.save(apply(BuildingDocument.builder()
                .building(access.building())
                .fileName(fileName)
                .fileSize(file.getSize())
                .uploadedAt(LocalDateTime.now())
                .build(), request));
        contentRepository.save(new DocumentContent(document.getId(), file.getBytes()));
        return document;
    }

    @Transactional
    public BuildingDocument update(BuildingAccess access, Long id, DocumentUpdateRequest request) {
        return documentRepository.save(apply(find(access, id), request));
    }

    @Transactional(readOnly = true)
    public Download download(BuildingAccess access, Long id) {
        BuildingDocument document = find(access, id);
        return new Download(document.getFileName(), contentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Belge bulunamadı: " + id)).getData());
    }

    @Transactional
    public void delete(BuildingAccess access, Long id) {
        documentRepository.delete(find(access, id));
        contentRepository.deleteById(id);
    }

    /** Sakine kapalı belge, sakin için yok sayılır; varlığı da belli edilmez. */
    private BuildingDocument find(BuildingAccess access, Long id) {
        return documentRepository.findByIdAndBuildingId(id, access.buildingId())
                .filter(document -> access.isManager() || document.isVisibleToResidents())
                .orElseThrow(() -> new ResourceNotFoundException("Belge bulunamadı: " + id));
    }

    private static BuildingDocument apply(BuildingDocument document, DocumentUpdateRequest request) {
        document.setTitle(request.getTitle().trim());
        document.setCategory(request.getCategory().trim());
        document.setVisibleToResidents(request.isVisibleToResidents());
        return document;
    }

    private static String fileName(String original) {
        String name = original == null ? "" : original.replaceAll("^.*[/\\\\]", "").replaceAll("\\p{Cntrl}", "").trim();
        return name.substring(Math.max(0, name.length() - 200));
    }
}
