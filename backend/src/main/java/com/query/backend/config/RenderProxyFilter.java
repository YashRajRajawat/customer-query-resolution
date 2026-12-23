package com.query.backend.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

// The Render web service has a public URL. Only the Next.js servers should call its API.
@Component
@Profile("render")
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class RenderProxyFilter extends OncePerRequestFilter {
    private final byte[] key;

    public RenderProxyFilter(@Value("${API_PROXY_KEY}") String key) {
        if (!key.matches("[A-Za-z0-9+/=_-]{43,128}")) {
            throw new IllegalArgumentException("API_PROXY_KEY must be a Base64-encoded random key");
        }
        this.key = key.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws IOException, ServletException {
        if ("GET".equals(request.getMethod()) && "/healthz".equals(request.getRequestURI())) {
            chain.doFilter(request, response);
            return;
        }
        String supplied = request.getHeader("X-Proxy-Key");
        if (supplied == null || !MessageDigest.isEqual(key, supplied.getBytes(StandardCharsets.UTF_8))) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            return;
        }
        chain.doFilter(request, response);
    }
}
