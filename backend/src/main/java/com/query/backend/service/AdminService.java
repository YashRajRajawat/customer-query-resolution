package com.query.backend.service;

import java.nio.charset.StandardCharsets;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import com.query.backend.dto.*;
import com.query.backend.entity.Admins;
import com.query.backend.repository.AdminRepository;

@Service
public class AdminService {
    private final AdminRepository admins;
    private final BCryptPasswordEncoder encoder;
    private final AdminTokens tokens;
    private final String dummy;

    public AdminService(AdminRepository admins, BCryptPasswordEncoder encoder, AdminTokens tokens) {
        this.admins = admins;
        this.encoder = encoder;
        this.tokens = tokens;
        dummy = encoder.encode(java.util.UUID.randomUUID().toString());
    }

    public ResponseEntity<String> register(RegistrationRequest request) {
        String password = request.getPassword();
        if (!Input.email(request.getEmail()) || !Input.text(request.getName(), 100)
                || !Input.text(request.getContact(), 40) || !validPassword(password)
                || !password.equals(request.getConfirmPassword())) {
            return ResponseEntity.badRequest().body("Check fields and matching passwords (12 characters minimum, 72 bytes maximum).");
        }
        if (admins.findByEmail(request.getEmail()).isPresent()) {
            return ResponseEntity.badRequest().body("Email is already registered");
        }
        Admins admin = new Admins();
        admin.setName(request.getName());
        admin.setContact(request.getContact());
        admin.setEmail(request.getEmail());
        admin.setPassword(encoder.encode(password));
        admins.save(admin);
        return ResponseEntity.ok("Admin registered successfully");
    }

    private boolean validPassword(String value) {
        return value != null && !value.isBlank() && value.length() >= 12
            && value.getBytes(StandardCharsets.UTF_8).length <= 72;
    }

    public ResponseEntity<String> login(LoginRequest request) {
        if (Input.email(request.getEmail()) && validPassword(request.getPassword())) {
            Admins admin = admins.findByEmail(request.getEmail()).orElse(null);
            if (encoder.matches(request.getPassword(), admin == null ? dummy : admin.getPassword()) && admin != null) {
                return ResponseEntity.ok(tokens.issue(admin.getId()));
            }
        }
        return ResponseEntity.status(401).body("Invalid email or password");
    }
}
