package com.query.backend.config;

import com.query.backend.service.TicketMailer;
import com.query.backend.service.TicketNotice;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

// Explicit opt-in only. Never read the application's SMTP settings or customer data.
class MailtrapSandboxIT {
    @Test
    void submitSyntheticPair() throws InterruptedException {
        assertEquals("capture-only", System.getProperty("mailtrap.mode"), "Use staging/mailtrap.ps1");
        String host = switch (System.getProperty("mailtrap.region", "")) {
            case "Global" -> "sandbox.smtp.mailtrap.io";
            case "EU" -> "sandbox.smtp.eu.mailtrap.io";
            default -> throw new IllegalArgumentException("Choose Global or EU");
        };
        var smtp = new MailConfig().smtp(host, 2525, System.getenv("CQR_SANDBOX_USER"),
            System.getenv("CQR_SANDBOX_PASSWORD"));
        var recorder = new SmtpCaptureTests.RecordingSender(smtp) {
            @Override public void send(org.springframework.mail.SimpleMailMessage... messages) {
                try {
                    super.send(messages);
                } catch (org.springframework.mail.MailException failure) {
                    System.err.println("Sandbox SMTP failure type: " + failure.getMostSpecificCause().getClass().getSimpleName());
                    throw failure;
                }
            }
        };
        var mailer = new TicketMailer(recorder, "support@example.invalid", Runnable::run);
        String resume = System.getProperty("mailtrap.resolveOnly");
        String ticket = resume == null ? "TCK-" + UUID.randomUUID() : resume;
        assertTrue(ticket.matches("TCK-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}"));
        System.out.println("Sandbox ticket " + ticket);
        if (resume == null) {
            mailer.notifyCustomer(new TicketNotice("tester@example.invalid", ticket, false));
            assertEquals(1, recorder.accepted, "Sandbox receipt failed");
            // Space out separate SMTP connections on the free sandbox.
            Thread.sleep(12000);
        }
        mailer.notifyCustomer(new TicketNotice("tester@example.invalid", ticket, true));
        assertEquals(resume == null ? 2 : 1, recorder.accepted, "Sandbox resolution failed");
        System.out.println("Check both Mailtrap Sandbox messages for " + ticket);
    }
}
