package com.query.backend;

import static org.junit.jupiter.api.Assertions.*;
import com.query.backend.config.MailConfig;
import com.query.backend.service.*;
import java.util.ArrayList;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mail.*;

class TicketMailerTests {
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"staging", "render"})
    void hostedProfilesBlockTicketMailEvenWhenEnabled(String profile) {
        try (var context = new AnnotationConfigApplicationContext()) {
            var environment = new MockEnvironment().withProperty("app.mail-enabled", "true");
            environment.setActiveProfiles(profile);
            context.setEnvironment(environment);
            context.register(MailConfig.class, TicketMailer.class);
            context.refresh();
            assertTrue(context.getBeansOfType(MailSender.class).isEmpty());
            assertTrue(context.getBeansOfType(TicketMailer.class).isEmpty());
        }
    }

    @Test void deliveryAndFailure() {
        var sent = new ArrayList<SimpleMailMessage>();
        MailSender fake = new MailSender() {
            public void send(SimpleMailMessage message) { send(new SimpleMailMessage[]{message}); }
            public void send(SimpleMailMessage... messages) {
                if (sent.size() >= 2) throw new MailSendException("simulated failure");
                sent.addAll(java.util.List.of(messages));
            }
        };
        var mailer = new TicketMailer(fake, "support@example.invalid");
        String id = "TCK-" + java.util.UUID.randomUUID();
        var closed = new TicketNotice("customer@example.invalid", id, true);
        mailer.notifyCustomer(new TicketNotice(closed.email(), id, false));
        mailer.notifyCustomer(closed);
        assertEquals(2, sent.size());
        assertEquals(closed.email(), sent.getFirst().getTo()[0]);
        assertTrue(sent.getFirst().getText().contains(id));
        assertTrue(sent.getLast().getSubject().contains("resolved"));
        assertDoesNotThrow(() -> mailer.notifyCustomer(closed));
    }
}
