package com.query.backend.controller;

import java.security.Principal;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import com.query.backend.entity.Tickets;
import com.query.backend.repository.TicketRepository;
import com.query.backend.service.TicketService;

@RestController
@RequestMapping("/api/admin/tickets")
public class TicketController {
    private final TicketRepository tickets;
    private final TicketService service;

    public TicketController(TicketRepository tickets, TicketService service) {
        this.tickets = tickets;
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<TicketRepository.Summary>> sendTickets(@RequestParam(defaultValue = "0") int page) {
        if (page < 0 || page > 100000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var result = tickets.findAllByOrderByIdDesc(PageRequest.of(page, 25));
        return ResponseEntity.ok().header("X-Total-Count", Long.toString(result.getTotalElements()))
            .body(result.getContent());
    }

    @GetMapping("/{ticketId}")
    public Tickets getTicketById(@PathVariable String ticketId) {
        return tickets.findByTicketId(ticketId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @PostMapping("/{ticketId}/claim")
    public void claim(@PathVariable String ticketId, Principal admin) {
        service.update(ticketId, Long.valueOf(admin.getName()), false, null);
    }

    public record Resolution(String message) {}

    @PostMapping("/{ticketId}/resolve")
    public void resolve(@PathVariable String ticketId, Principal admin, @RequestBody Resolution body) {
        service.update(ticketId, Long.valueOf(admin.getName()), true, body.message());
    }
}
