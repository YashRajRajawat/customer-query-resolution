package com.query.backend;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable(named = "RUN_DB_TESTS", matches = "true")
@SpringBootTest(properties = "app.mail-enabled=false")
class BackendApplicationTests {

	@Test
	void contextLoads() {
	}

}
