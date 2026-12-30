package com.example.ays.controller;

import com.example.ays.dto.ExpenseCreateRequest;
import com.example.ays.entity.Expense;
import com.example.ays.service.BuildingAccess;
import com.example.ays.service.ExpenseService;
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
@RequestMapping("/api/expenses")
@RequiredArgsConstructor
public class ExpenseController {

    private final ExpenseService expenseService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Expense create(BuildingAccess access, @Valid @RequestBody ExpenseCreateRequest request) {
        access.requireManager();
        return expenseService.createExpense(request, access);
    }

    @GetMapping
    public List<Expense> findAll(BuildingAccess access) {
        return expenseService.findAll(access);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(BuildingAccess access, @PathVariable Long id) {
        access.requireManager();
        expenseService.delete(access, id);
    }
}
