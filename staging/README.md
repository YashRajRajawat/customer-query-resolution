# Staging preparation

This directory contains templates and an offline checker. No infrastructure is created. The templates are a configuration checklist. Spring and Next do not automatically read these files from this folder.

## 1. Prepare a separate MySQL database

The existing TiDB Cloud Starter database uses MySQL compatibility mode. Keep its current tables and first admin. Skip creation steps for an existing schema. For a new installation, use a separate database isolated from customer data. The templates use the schema name `support_staging` and runtime username `support_app`. The automated integration test uses a different, disposable schema called `support_test`.

1. Record the provider's database DNS name, port and CA certificate requirements. Plan private access from the backend only. Keep the database off the public internet. Enable backups before adding data.
2. Have a database owner create an empty `support_staging` schema with utf8mb4. Confirm the selected schema with `SELECT DATABASE();` before applying [fresh.sql](../backend/db/fresh.sql) once. Hibernate validates the tables at startup. For a restored legacy copy, follow the [migration plan](../DEPLOYMENT.md) instead.
3. Create a dedicated runtime account with a generated password. Grant SELECT, INSERT and UPDATE on this schema only for current ticket and admin requests. Keep schema changes and initial admin provisioning with the operator. Follow the [first login instructions](../README.md#database-and-first-login) using a synthetic staging admin.
4. Set `SPRING_DATASOURCE_URL` using the DNS name on the certificate, for example `jdbc:mysql://db.example.invalid:3306/support_staging?sslMode=VERIFY_IDENTITY`. Replace the example host. If the provider uses a private CA, plan a backend-specific JVM trust store containing its CA. Keep verification enabled.
5. Store `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` and a separate `JWT_SECRET` in the backend secret manager. Generate the JWT key from 32 random bytes encoded as standard Base64. Never reuse production secrets or paste credentials into chat.

## 2. Keep SMTP off

Use `SPRING_PROFILES_ACTIVE=staging,render` on Render and `MAIL_ENABLED=false`. Leave all SMTP fields out of staging. The staging profile excludes both the ticket mailer and its SMTP configuration. The fake sender tests verify notification content and error handling without a provider.

For a future approved transport test, choose an isolated capture-only SMTP service with authenticated STARTTLS and no external forwarding. Record its SMTP host, port (typically 587), username, password and accepted sender address. These map to `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `SMTP_FROM`. Keep them in the separate test environment only. The current adapter does not support implicit TLS on port 465. No provider account or real sender verification is needed for this preparation step.

## 3. Plan the two frontend servers

- [Customer server](web.env.example) and [admin server](admin.env.example) use the same HTTPS Render origin for `API_BASE_URL`, without a trailing slash or `/api`.
- Set `ADMIN_ORIGIN` to the exact public HTTPS origin of the admin site. Keep it distinct from the API origin. Preserve the browser Origin header at the reverse proxy.
- Use the complete TiDB-prefixed application username from Connect. The templates use port 4000. Only the backend needs TiDB access.
- Set the same `API_PROXY_KEY` in all three server environments. Generate it separately from JWT_SECRET using 32 random bytes in standard Base64. Never prefix it with NEXT_PUBLIC_. Local development without the render profile can omit this key on both frontend servers.
- Keep database, JWT and mail settings on the [backend](backend.env.example) only. Use synthetic staging tickets.

## 4. Check the planned values offline

From the repository root with Node 22, optionally copy the templates into ignored files for validation. Use synthetic secrets for a rehearsal. Skip local copies of real credentials if you use a secret manager.

```powershell
foreach ($service in 'backend', 'web', 'admin') {
    $file = "staging/$service.env"
    if (-not (Test-Path -LiteralPath $file)) {
        Copy-Item -LiteralPath "$file.example" -Destination $file
    }
}
```

Replace the example hosts and fill in the blank fields. Quote values containing spaces or #. Run `node staging/check.mjs`. The checker reads only these three files, reports field names without values, and makes no network calls. It expects the schema name and exact URL format shown above. It cannot verify key randomness, credentials, provider permissions, DNS, TLS or reachability. To run the checker tests without any files, use `node --test staging/check.test.mjs`.

Keep the filled files private. Inject the settings into their respective services only when deployment is approved.
