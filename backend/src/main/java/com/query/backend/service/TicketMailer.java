package com.query.backend.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.MailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@Profile("!staging & !render")
@ConditionalOnProperty(name = "app.mail-enabled", havingValue = "true")
public class TicketMailer {
    private static final Logger LOG = LoggerFactory.getLogger(TicketMailer.class);
    private final MailSender sender;
    private final String from;

    public TicketMailer(MailSender sender, @Value("${SMTP_FROM}") String from) {
        if (!Input.email(from)) throw new IllegalArgumentException("Invalid SMTP_FROM");
        this.sender = sender;
        this.from = from;
    }

    @TransactionalEventListener
    public void notifyCustomer(TicketNotice notice) {
        if (!Input.email(notice.email())) {
            LOG.warn("Skipped ticket notification due to invalid recipient");
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(notice.email());
        message.setSubject(notice.closed() ? "Support ticket resolved" : "Support ticket received");
        String instructions = notice.ticketId().matches("TCK-[a-f0-9-]{36}")
            ? "Use this ID and your email on the Ticket Status page."
            : "Please contact support for details about this older ticket.";
        message.setText("Ticket ID: " + notice.ticketId() + "\n" + instructions);
        try {
            sender.send(message);
        } catch (MailException failure) {
            LOG.warn("Ticket notification failed after commit ({})", failure.getClass().getSimpleName());
        }
    }
}
