package com.query.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.TestExecutionListeners;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.support.DependencyInjectionTestExecutionListener;
import tools.jackson.databind.json.JsonMapper;

@EnabledIfEnvironmentVariable(named = "RUN_DB_TESTS", matches = "true")
@ActiveProfiles({"staging", "render"})
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"app.mail-enabled=false", "server.address=127.0.0.1",
                "API_PROXY_KEY=" + BackendApplicationTests.TEST_KEY})
@TestExecutionListeners(DependencyInjectionTestExecutionListener.class)
class BackendApplicationTests {
    static final String TEST_KEY = "synthetic-key-for-isolated-http-integration-tests";
    @LocalServerPort int port;
    @Autowired JdbcTemplate database;
    @Autowired BCryptPasswordEncoder passwords;

    private final HttpClient client = HttpClient.newHttpClient();
    private final JsonMapper json = new JsonMapper();

    private String request(String path, String body, String token, int expected) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/" + path));
        builder.header("X-Proxy-Key", TEST_KEY);
        if (token != null) builder.header("Authorization", "Bearer " + token);
        if (body != null) builder.header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body));
        var result = client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(expected, result.statusCode(), path);
        return result.body();
    }

    @Test void publicHealthAndPrivateApi() throws Exception {
        var base = "http://127.0.0.1:" + port;
        var health = HttpRequest.newBuilder(URI.create(base + "/healthz")).build();
        var result = client.send(health, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, result.statusCode());
        assertEquals("ok", result.body());
        var ready = HttpRequest.newBuilder(URI.create(base + "/readyz")).GET();
        assertEquals(403, client.send(ready.build(), HttpResponse.BodyHandlers.discarding()).statusCode());
        var probe = client.send(ready.header("X-Proxy-Key", TEST_KEY).build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(204, probe.statusCode());
        assertEquals("", probe.body());
        assertEquals("no-store", probe.headers().firstValue("cache-control").orElseThrow());
        var direct = HttpRequest.newBuilder(URI.create(base + "/api/query"))
            .POST(HttpRequest.BodyPublishers.ofString("{}"));
        assertEquals(403, client.send(direct.build(), HttpResponse.BodyHandlers.discarding()).statusCode());
        direct.header("X-Proxy-Key", "incorrect");
        assertEquals(403, client.send(direct.build(), HttpResponse.BodyHandlers.discarding()).statusCode());
    }

    @Test void resolveAndTrackTicket() throws Exception {
        assertEquals("support_test", database.queryForObject("SELECT DATABASE()", String.class));
        String email = UUID.randomUUID() + "@example.invalid";
        String password = UUID.randomUUID().toString();
        database.update("INSERT INTO admins(name,email,password) VALUES(?,?,?)",
                "Test admin", email, passwords.encode(password));
        try {
            String credentials = json.writeValueAsString(java.util.Map.of("email", email, "password", password));
            request("admin/tickets", null, null, 401);
            String token = request("admin/login", credentials, null, 200);
            assertEquals(false, json.readTree(request("admin/permissions", null, token, 200)).get("register").asBoolean());
            request("admin/register", "{}", token, 403);
            String created = request("query", """
                    {"name":"Customer","email":"%s","contact":"1234567890","query":"Sample"}
                    """.formatted(email), null, 200);
            String id = json.readTree(created).get("ticketId").asString();
            String path = "admin/tickets/" + id;
            var first = json.readTree(request("admin/tickets?page=0", null, token, 200)).get(0);
            assertEquals(id, first.get("ticketId").asString());
            assertEquals(3, first.size());
            assertEquals(false, first.has("customer"));
            request("admin/tickets?page=-1", null, token, 400);
            assertEquals("OPEN", json.readTree(request(path, null, token, 200)).get("status").asString());
            request(path + "/claim", "{}", token, 200);
            assertEquals("IN_PROGRESS", json.readTree(request(path, null, token, 200)).get("status").asString());
            String message = json.writeValueAsString(java.util.Map.of("message", "Resolved"));
            request(path + "/resolve", message, token, 200);
            request(path + "/resolve", message, token, 409);
            String lookup = json.writeValueAsString(java.util.Map.of("ticketId", id, "email", email));
            request("query/status", lookup.replace(email, "other@example.invalid"), null, 404);
            var result = json.readTree(request("query/status", lookup, null, 200));
            assertEquals("CLOSED", result.get("status").asString());
            assertEquals("Resolved", result.get("resolution").asString());
            assertEquals(2, result.size());
        } finally {
            database.update("DELETE FROM tickets WHERE customer_id IN (SELECT id FROM customers WHERE email=?)", email);
            database.update("DELETE FROM customers WHERE email=?", email);
            database.update("DELETE FROM admins WHERE email=?", email);
        }
    }
}
