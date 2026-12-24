package com.query.backend.controller;

import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataAccessException;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@Profile("render")
@RestController
public class ReadinessController {
    private final JdbcTemplate database;

    public ReadinessController(JdbcTemplate database) {
        this.database = database;
    }

    @GetMapping("/readyz")
    public ResponseEntity<Void> ready() {
        try {
            // Check schema access without reading customer records.
            database.queryForList("SELECT ticket_id FROM tickets WHERE 1 = 0");
            return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
        } catch (DataAccessException unavailable) {
            return ResponseEntity.status(503).cacheControl(CacheControl.noStore()).build();
        }
    }
}
