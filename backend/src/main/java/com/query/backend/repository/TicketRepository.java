package com.query.backend.repository;

import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import com.query.backend.entity.TicketStatus;

import org.springframework.data.jpa.repository.JpaRepository;
import com.query.backend.entity.Tickets;

public interface TicketRepository extends JpaRepository<Tickets, Long> {
    record Summary(String ticketId, String query, TicketStatus status) {}
    Page<Summary> findAllByOrderByIdDesc(Pageable page);
    Optional<Tickets> findByTicketId(String ticketId);
}
