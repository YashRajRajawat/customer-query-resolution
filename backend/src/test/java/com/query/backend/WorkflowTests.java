package com.query.backend;

import static org.junit.jupiter.api.Assertions.*;

import java.util.*;
import org.junit.jupiter.api.Test;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.server.ResponseStatusException;
import com.query.backend.dto.*;
import com.query.backend.entity.*;
import com.query.backend.repository.*;
import com.query.backend.service.*;

class WorkflowTests {
    @SuppressWarnings("unchecked")
    private static <T> T repository(Class<T> type) {
        Map<String, Object> rows = new HashMap<>();
        return (T) java.lang.reflect.Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type},
            (proxy, method, args) -> {
                if (method.getName().startsWith("findBy")) return Optional.ofNullable(rows.get(args[0]));
                if (!method.getName().equals("save")) throw new UnsupportedOperationException();
                switch (args[0]) {
                    case Admins a -> { a.setId(42L); rows.put(a.getEmail(), a); }
                    case Customers c -> rows.put(c.getEmail(), c);
                    case Tickets t -> rows.put(t.getTicketId(), t);
                    default -> throw new UnsupportedOperationException();
                }
                return args[0];
            });
    }

    @Test void credentialsAndToken() {
        AdminTokens tokens = new AdminTokens(Base64.getEncoder().encodeToString(new byte[32]));
        AdminRepository repo = repository(AdminRepository.class);
        AdminService service = new AdminService(repo, new BCryptPasswordEncoder(4), tokens);
        RegistrationRequest form = new RegistrationRequest();
        form.setName("Test");
        form.setContact("1234567890");
        form.setEmail("admin@example.invalid");
        form.setPassword("example-only-password");
        form.setConfirmPassword(form.getPassword());

        assertTrue(service.register(form).getStatusCode().is2xxSuccessful());
        assertNotEquals(form.getPassword(), repo.findByEmail(form.getEmail()).orElseThrow().getPassword());
        LoginRequest login = new LoginRequest();
        login.setEmail(form.getEmail());
        login.setPassword(form.getPassword());
        String token = service.login(login).getBody();
        assertEquals("42", tokens.verify(token).orElseThrow());
        assertTrue(tokens.verify("broken").isEmpty());
        login.setPassword("incorrect-password");
        assertEquals(401, service.login(login).getStatusCode().value());
    }

    @Test void lifecycle() {
        var repo = repository(TicketRepository.class);
        var customers = repository(CustomerRepository.class);
        List<Object> events = new ArrayList<>();
        var service = new TicketService(customers, repo, events::add);
        var request = new QueryRequest();
        request.setEmail("person@example.invalid");
        request.setName("Person");
        request.setContact("1234567890");
        request.setQuery("Help");
        String id = service.createTicket(request);

        assertThrows(ResponseStatusException.class, () -> service.track(id, "other@example.invalid"));
        assertEquals(TicketStatus.OPEN, service.track(id, request.getEmail()).status());
        service.update(id, 1L, false, null);
        assertEquals(List.of(new TicketNotice(request.getEmail(), id, false)), events);
        assertThrows(ResponseStatusException.class, () -> service.update(id, 2L, true, "No"));
        service.update(id, 1L, true, "Done");
        assertEquals("Done", service.track(id, request.getEmail()).resolution());
        assertThrows(ResponseStatusException.class, () -> service.update(id, 1L, true, "Again"));
        assertEquals(List.of(new TicketNotice(request.getEmail(), id, false),
            new TicketNotice(request.getEmail(), id, true)), events);
    }
}
