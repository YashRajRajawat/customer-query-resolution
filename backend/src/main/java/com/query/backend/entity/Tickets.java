package com.query.backend.entity;

import java.time.LocalDateTime;

import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.CreationTimestamp;

import jakarta.persistence.*;

@Entity
@Table(name = "tickets")
public class Tickets {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "ticket_id")
    private String ticketId;

    @Column(length = 4000)
    private String query;

    @Version
    private Long version;
    private Long assignedAdminId;
    @Column(length = 4000)
    private String resolution;

    public Long getAssignedAdminId() { return assignedAdminId; }
    public void setAssignedAdminId(Long value) { assignedAdminId = value; }
    public String getResolution() { return resolution; }
    public void setResolution(String value) { resolution = value; }

    @Enumerated(EnumType.STRING)
    @ColumnDefault("'OPEN'")
    private TicketStatus status;
    
    @ManyToOne
    private Customers customer;

    @CreationTimestamp
    private LocalDateTime created_at;

    // Getters and Setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getQuery() {
        return query;
    }

    public void setQuery(String query) {
        this.query = query;
    }

    public Customers getCustomer() {
        return customer;
    }

    public void setCustomer(Customers customer) {
        this.customer = customer;
    }

    public String getTicketId() {
        return ticketId;
    }

    public void setTicketId(String ticketId) {
        this.ticketId = ticketId;
    }

    public TicketStatus getStatus() {
        return status;
    }

    public void setStatus(TicketStatus status) {
        this.status = status;
    }

    public LocalDateTime getCreated_at() {
        return created_at;
    }

    public void setCreated_at(LocalDateTime created_at) {
        this.created_at = created_at;
    }
}
