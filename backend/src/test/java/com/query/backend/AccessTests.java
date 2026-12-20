package com.query.backend;

import com.query.backend.config.SecurityConfig;
import com.query.backend.service.AdminTokens;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.*;
import org.springframework.mock.web.*;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;

import static org.junit.jupiter.api.Assertions.assertEquals;

class AccessTests {
    @Configuration
    @EnableWebSecurity
    @Import(SecurityConfig.class)
    static class TestConfig {
        @Bean AdminTokens tokens() {
            return new AdminTokens(java.util.Base64.getEncoder().encodeToString(new byte[32]));
        }
    }

    private int status(FilterChainProxy chain, String method, String path, String token) throws Exception {
        var request = new MockHttpServletRequest(method, path);
        request.setServletPath(path);
        if (token != null) request.addHeader("Authorization", "Bearer " + token);
        var response = new MockHttpServletResponse();
        chain.doFilter(request, response, (req, res) -> response.setStatus(204));
        return response.getStatus();
    }

    @Test void accessRules() throws Exception {
        try (var context = new AnnotationConfigWebApplicationContext()) {
            context.setServletContext(new MockServletContext());
            context.register(TestConfig.class);
            context.refresh();
            var chain = context.getBean(FilterChainProxy.class);
            var token = context.getBean(AdminTokens.class).issue(1L);
            assertEquals(204, status(chain, "POST", "/api/query", null));
            assertEquals(204, status(chain, "POST", "/api/query/status", null));
            assertEquals(204, status(chain, "POST", "/api/admin/login", null));
            assertEquals(401, status(chain, "POST", "/api/admin/register", null));
            assertEquals(401, status(chain, "GET", "/api/admin/tickets", "invalid"));
            assertEquals(204, status(chain, "GET", "/api/admin/tickets", token));
            assertEquals(204, status(chain, "POST", "/api/admin/register", token));
            assertEquals(403, status(chain, "GET", "/other", token));
        }
    }
}
