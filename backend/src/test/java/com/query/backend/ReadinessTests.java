package com.query.backend;

import com.query.backend.controller.ReadinessController;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.jupiter.api.Assertions.*;

class ReadinessTests {
    @Test void databaseFailureReturnsNoDetails() {
        var controller = new ReadinessController(new JdbcTemplate() {
            @Override public List<Map<String, Object>> queryForList(String sql) {
                throw new DataAccessResourceFailureException("private database details");
            }
        });
        var result = controller.ready();
        assertEquals(503, result.getStatusCode().value());
        assertEquals("no-store", result.getHeaders().getCacheControl());
        assertNull(result.getBody());
    }
}
