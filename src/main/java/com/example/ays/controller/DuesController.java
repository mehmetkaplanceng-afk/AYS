package com.example.ays.controller;

import com.example.ays.dto.DuesBulkRequest;
import com.example.ays.dto.DuesBulkResponse;
import com.example.ays.dto.DuesCreateRequest;
import com.example.ays.dto.DuesPayRequest;
import com.example.ays.dto.ReminderResponse;
import com.example.ays.entity.Dues;
import com.example.ays.service.BuildingAccess;
import com.example.ays.service.DuesService;
import com.example.ays.service.ReminderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/dues")
@RequiredArgsConstructor
public class DuesController {

    private final DuesService duesService;
    private final ReminderService reminderService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Dues create(BuildingAccess access, @Valid @RequestBody DuesCreateRequest request) {
        access.requireManager();
        return duesService.create(request, access);
    }

    @PostMapping("/bulk")
    @ResponseStatus(HttpStatus.CREATED)
    public DuesBulkResponse createForAll(BuildingAccess access, @Valid @RequestBody DuesBulkRequest request) {
        access.requireManager();
        return duesService.createForAll(request, access);
    }

    @PostMapping("/reminders")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ReminderResponse remind(BuildingAccess access) {
        access.requireManager();
        return reminderService.sendOverdue(access);
    }

    @GetMapping
    public List<Dues> findAll(BuildingAccess access) {
        return duesService.findAll(access);
    }

    @PostMapping("/{id}/pay")
    public Dues payDues(BuildingAccess access, @PathVariable Long id, @Valid @RequestBody DuesPayRequest request) {
        access.requireManager();
        return duesService.payDues(access, id, request);
    }

    @PostMapping("/{id}/cancel-payment")
    public Dues cancelPayment(BuildingAccess access, @PathVariable Long id) {
        access.requireManager();
        return duesService.cancelPayment(access, id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(BuildingAccess access, @PathVariable Long id) {
        access.requireManager();
        duesService.delete(access, id);
    }
}
