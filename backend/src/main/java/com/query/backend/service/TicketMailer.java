package com.query.backend.service;

import java.net.ConnectException;
import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import org.eclipse.angus.mail.smtp.SMTPAddressFailedException;
import org.eclipse.angus.mail.smtp.SMTPSendFailedException;
import org.eclipse.angus.mail.smtp.SMTPSenderFailedException;
import org.eclipse.angus.mail.util.MailConnectException;
import org.springframework.beans.factory.annotation.Qualifier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.mail.MailException;
import org.springframework.mail.MailSendException;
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
    private final Executor executor;
    private static final int[] RETRY_SECONDS = {12, 30};

    public TicketMailer(MailSender sender, @Value("${SMTP_FROM}") String from,
                        @Qualifier("mailExecutor") Executor executor) {
        if (!Input.email(from)) throw new IllegalArgumentException("Invalid SMTP_FROM");
        this.sender = sender;
        this.from = from;
        this.executor = executor;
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
            executor.execute(() -> deliver(message));
        } catch (RejectedExecutionException full) {
            LOG.warn("Ticket notification dropped because the mail queue is unavailable");
        }
    }

    private void deliver(SimpleMailMessage message) {
        for (int attempt = 0; ; attempt++) {
            try {
                sender.send(message);
                return;
            } catch (MailException failure) {
                if (attempt == RETRY_SECONDS.length || !retryable(failure)) {
                    LOG.warn("Ticket notification failed after {} attempt(s) ({})",
                        attempt + 1, failure.getClass().getSimpleName());
                    return;
                }
                LOG.warn("Retrying ticket notification in {} seconds", RETRY_SECONDS[attempt]);
                try {
                    TimeUnit.SECONDS.sleep(RETRY_SECONDS[attempt]);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    LOG.warn("Ticket notification retry interrupted");
                    return;
                }
            }
        }
    }

    // A read timeout after DATA can mean the server already accepted the message.
    private static boolean retryable(MailException failure) {
        if (!(failure instanceof MailSendException send)) return false;
        var failures = send.getMessageExceptions();
        if (failures.length > 1) return false;
        Throwable cause = failures.length == 1 ? failures[0] : send.getCause();
        for (; cause != null; cause = cause.getCause()) {
            if (cause instanceof MailConnectException || cause instanceof ConnectException) return true;
            int code = switch (cause) {
                case SMTPAddressFailedException e -> e.getReturnCode();
                case SMTPSenderFailedException e -> e.getReturnCode();
                case SMTPSendFailedException e -> e.getReturnCode();
                default -> 0;
            };
            if (code != 0) return code >= 400 && code < 500;
        }
        return false;
    }
}
