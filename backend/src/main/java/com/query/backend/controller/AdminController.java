package com.query.backend.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.query.backend.dto.LoginRequest;
import com.query.backend.dto.RegistrationRequest;
import com.query.backend.service.AdminService;

import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import java.security.Principal;
import java.util.Set;
import java.util.Map;


@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService adminService;

    private final Set<Long> operators;

    AdminController(AdminService adminService, @Value("${ADMIN_OPERATOR_IDS:}") Set<Long> operators) {
        this.adminService = adminService;
        this.operators = operators;
    }

    @GetMapping("/permissions")
    public Map<String, Boolean> permissions(Principal caller) {
        return Map.of("register", operators.contains(Long.valueOf(caller.getName())));
    }

    @PostMapping("/register")
    public ResponseEntity<String> handleRegister(@RequestBody RegistrationRequest request, Principal caller) {
        if (!operators.contains(Long.valueOf(caller.getName()))) return ResponseEntity.status(403).build();
        return adminService.register(request);
    }
    
    @PostMapping("/login")
    public ResponseEntity<String> handleLogin(@RequestBody LoginRequest request) {
        return adminService.login(request);
    }
    
}
