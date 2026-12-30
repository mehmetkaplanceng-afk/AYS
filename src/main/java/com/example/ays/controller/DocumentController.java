package com.example.ays.controller;

import com.example.ays.dto.DocumentUpdateRequest;
import com.example.ays.entity.BuildingDocument;
import com.example.ays.service.BuildingAccess;
import com.example.ays.service.DocumentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequestMapping("/api/documents")
@RequiredArgsConstructor
public class DocumentController {

    private final DocumentService documentService;

    @GetMapping
    public List<BuildingDocument> findAll(BuildingAccess access) {
        return documentService.findAll(access);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public BuildingDocument upload(BuildingAccess access, @Valid DocumentUpdateRequest request,
                                   @RequestParam MultipartFile file) throws IOException {
        access.requireManager();
        return documentService.upload(access, request, file);
    }

    @PutMapping("/{id}")
    public BuildingDocument update(BuildingAccess access, @PathVariable Long id,
                                   @Valid @RequestBody DocumentUpdateRequest request) {
        access.requireManager();
        return documentService.update(access, id, request);
    }

    /** Dosya tarayıcıda açılmaz, indirilir; yüklenen bir belge uygulamanın adına betik çalıştıramaz. */
    @GetMapping("/{id}/file")
    public ResponseEntity<byte[]> download(BuildingAccess access, @PathVariable Long id) {
        DocumentService.Download download = documentService.download(access, id);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(download.fileName(), StandardCharsets.UTF_8).build().toString())
                .body(download.data());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(BuildingAccess access, @PathVariable Long id) {
        access.requireManager();
        documentService.delete(access, id);
    }
}
