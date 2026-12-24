package com.query.backend.service;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.auth0.jwt.exceptions.JWTVerificationException;
import com.auth0.jwt.interfaces.JWTVerifier;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class AdminTokens {
    private static final String ISSUER = "support-admin";
    private static final int LIFETIME_SECONDS = 1800;
    private final Algorithm algorithm;
    private final JWTVerifier verifier;

    public AdminTokens(@Value("${app.jwt-key}") String secret) {
        byte[] key = Base64.getDecoder().decode(secret);
        if (key.length < 32) throw new IllegalArgumentException("JWT_SECRET must contain at least 32 bytes");
        // Match the previous signer's key-length selection, never the incoming token header.
        algorithm = key.length >= 64 ? Algorithm.HMAC512(key)
            : key.length >= 48 ? Algorithm.HMAC384(key) : Algorithm.HMAC256(key);
        verifier = JWT.require(algorithm).withIssuer(ISSUER).build();
    }

    public String issue(Long id) {
        Instant now = Instant.now();
        return JWT.create().withSubject(id.toString()).withIssuer(ISSUER)
            .withIssuedAt(now).withExpiresAt(now.plusSeconds(LIFETIME_SECONDS)).sign(algorithm);
    }

    public Optional<String> verify(String token) {
        if (token == null || token.length() > 2048) return Optional.empty();
        try {
            var jwt = verifier.verify(token);
            var issued = jwt.getIssuedAtAsInstant();
            var expires = jwt.getExpiresAtAsInstant();
            if (issued == null || expires == null || !expires.isAfter(issued)
                    || expires.isAfter(issued.plusSeconds(LIFETIME_SECONDS))) return Optional.empty();
            long id = Long.parseLong(jwt.getSubject());
            return id > 0 ? Optional.of(Long.toString(id)) : Optional.empty();
        } catch (JWTVerificationException | IllegalArgumentException invalid) {
            return Optional.empty();
        }
    }
}
