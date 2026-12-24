package com.query.backend;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.query.backend.service.AdminTokens;
import java.time.Instant;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.*;

class AdminTokensTests {
    private static AdminTokens tokens(int bytes) {
        return new AdminTokens(Base64.getEncoder().encodeToString(new byte[bytes]));
    }

    @ParameterizedTest
    @ValueSource(ints = {32, 48, 64})
    void keepsSigningPolicy(int length) {
        var tokens = tokens(length);
        String token = tokens.issue(42L);
        var decoded = JWT.decode(token);
        assertEquals("HS" + (length * 8), decoded.getAlgorithm());
        assertEquals("support-admin", decoded.getIssuer());
        assertEquals(decoded.getIssuedAtAsInstant().plusSeconds(1800), decoded.getExpiresAtAsInstant());
        assertEquals("42", tokens.verify(token).orElseThrow());
    }

    @Test void rejectsInvalidSessions() {
        assertThrows(IllegalArgumentException.class, () -> tokens(31));
        var tokens = tokens(32);
        var key = Algorithm.HMAC256(new byte[32]);
        Instant now = Instant.now().minusSeconds(10);
        var builder = JWT.create().withIssuer("support-admin").withSubject("42").withIssuedAt(now);
        assertTrue(tokens.verify(builder.sign(key)).isEmpty());
        assertTrue(tokens.verify(builder.withExpiresAt(now.plusSeconds(1)).sign(key)).isEmpty());
        assertTrue(tokens.verify(builder.withExpiresAt(now.plusSeconds(1801)).sign(key)).isEmpty());
        builder.withExpiresAt(now.plusSeconds(600));
        assertTrue(tokens.verify(builder.sign(Algorithm.HMAC256("different-test-only-key-material-0001"))).isEmpty());
        assertTrue(tokens.verify(builder.withSubject("invalid").sign(key)).isEmpty());
        assertTrue(tokens.verify(builder.withSubject("42").withIssuer("other").sign(key)).isEmpty());
        assertTrue(tokens.verify("x".repeat(2049)).isEmpty());
        assertTrue(tokens.verify(null).isEmpty());
    }
}
