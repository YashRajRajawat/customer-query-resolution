package com.query.backend.service;

import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import com.query.backend.dto.QueryRequest;
import com.query.backend.entity.*;
import com.query.backend.repository.*;

@Service
public class TicketService {
    private final CustomerRepository customers;
    private final TicketRepository tickets;
    private final ApplicationEventPublisher events;

    public TicketService(CustomerRepository customers, TicketRepository tickets, ApplicationEventPublisher events) {
        this.customers = customers;
        this.tickets = tickets;
        this.events = events;
    }

    @Transactional
    public String createTicket(QueryRequest request) {
        if (!Input.email(request.getEmail()) || !Input.text(request.getName(), 100)
                || !Input.text(request.getContact(), 40) || !Input.text(request.getQuery(), 4000)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        Customers customer = customers.findByEmail(request.getEmail()).orElseGet(() -> {
            Customers created = new Customers();
            created.setName(request.getName());
            created.setEmail(request.getEmail());
            created.setContact(request.getContact());
            return customers.save(created);
        });
        Tickets ticket = new Tickets();
        ticket.setTicketId("TCK-" + UUID.randomUUID());
        ticket.setQuery(request.getQuery());
        ticket.setStatus(TicketStatus.OPEN);
        ticket.setCustomer(customer);
        tickets.save(ticket);
        events.publishEvent(new TicketNotice(customer.getEmail(), ticket.getTicketId(), false));
        return ticket.getTicketId();
    }

    public record Tracking(TicketStatus status, String resolution) {}

    public Tracking track(String id, String email) {
        // Old sequential IDs are guessable. Keep them admin-only.
        if (!Input.email(email) || id == null || !id.matches("TCK-[a-f0-9-]{36}")) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        Tickets ticket = tickets.findByTicketId(id)
            .filter(t -> email.equalsIgnoreCase(t.getCustomer().getEmail()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return new Tracking(ticket.getStatus(), ticket.getResolution());
    }

    @Transactional
    public void update(String id, Long adminId, boolean close, String resolution) {
        Tickets ticket = tickets.findByTicketId(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (ticket.getStatus() == TicketStatus.CLOSED ||
                (ticket.getAssignedAdminId() != null && !adminId.equals(ticket.getAssignedAdminId()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
        if (close && !Input.text(resolution, 4000)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        ticket.setAssignedAdminId(adminId);
        ticket.setStatus(close ? TicketStatus.CLOSED : TicketStatus.IN_PROGRESS);
        if (close) {
            ticket.setResolution(resolution.trim());
            events.publishEvent(new TicketNotice(ticket.getCustomer().getEmail(), id, true));
        }
    }
}
