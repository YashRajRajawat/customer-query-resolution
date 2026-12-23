import assert from "node:assert/strict";
import { test } from "node:test";
import { check } from "./check.mjs";

function fixture() {
  const api = "https://api.example.test";
  const key = Buffer.alloc(32, 2).toString("base64");
  return {
    backend: {
      SPRING_PROFILES_ACTIVE: "staging,render",
      API_PROXY_KEY: key,
      MAIL_ENABLED: "false",
      SPRING_DATASOURCE_URL: "jdbc:mysql://db.example.test:3306/support_staging?sslMode=VERIFY_IDENTITY",
      SPRING_DATASOURCE_USERNAME: "support_app",
      SPRING_DATASOURCE_PASSWORD: "synthetic-only",
      JWT_SECRET: Buffer.alloc(32, 1).toString("base64"),
    },
    web: { API_BASE_URL: api, API_PROXY_KEY: key },
    admin: { API_BASE_URL: api, ADMIN_ORIGIN: "https://admin.example.test", API_PROXY_KEY: key },
  };
}

test("matching staging settings", () => assert.deepEqual(check(fixture()), []));

test("reject TiDB root, mismatched proxies and JWT key reuse", () => {
  const settings = fixture();
  settings.backend.SPRING_DATASOURCE_USERNAME = "prefix.root";
  settings.backend.API_PROXY_KEY = settings.backend.JWT_SECRET;
  assert.equal(check(settings).length, 3);
});

test("reject unsafe backend settings and missing credentials without printing values", () => {
  const settings = fixture();
  Object.assign(settings.backend, {
    SPRING_PROFILES_ACTIVE: "default", MAIL_ENABLED: "true",
    SPRING_DATASOURCE_URL: "jdbc:mysql://db.example.test/prod?sslMode=DISABLED",
    SPRING_DATASOURCE_USERNAME: "root", SPRING_DATASOURCE_PASSWORD: "",
    JWT_SECRET: "private-value", SMTP_PASSWORD: "private-value",
  });
  const errors = check(settings);
  assert.equal(errors.length, 7);
  assert.ok(!errors.join("").includes("private-value"));
});

test("reject mismatched origins, insecure URLs and frontend secrets", () => {
  const settings = fixture();
  settings.admin.ADMIN_ORIGIN = "http://admin.example.test";
  settings.web.API_BASE_URL = "https://api.example.invalid";
  settings.web.JWT_SECRET = settings.backend.JWT_SECRET;
  assert.equal(check(settings).length, 4);
});
