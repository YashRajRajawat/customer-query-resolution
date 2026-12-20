package com.query.backend.service;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import java.time.Instant;
import java.util.*;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class AdminTokens {
    private final SecretKey key;

    public AdminTokens(@Value("${app.jwt-key}") String secret) {
        key = Keys.hmacShaKeyFor(Base64.getDecoder().decode(secret));
    }

    public String issue(Long id) {
        Instant now = Instant.now();
        return Jwts.builder().subject(id.toString()).issuer("support-admin")
            .issuedAt(Date.from(now)).expiration(Date.from(now.plusSeconds(1800)))
            .signWith(key).compact();
    }

    public Optional<String> verify(String token) {
        try {
            Claims claims = Jwts.parser().verifyWith(key).requireIssuer("support-admin")
                .build().parseSignedClaims(token).getPayload();
            return claims.getExpiration() == null ? Optional.empty() : Optional.ofNullable(claims.getSubject());
        } catch (JwtException | IllegalArgumentException invalid) {
            return Optional.empty();
        }
    }
}
