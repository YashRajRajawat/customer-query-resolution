# Customer Query Resolution

Customers submit a support request and check its status. Admins claim tickets and record a resolution. Two independent Next.js servers forward requests to one Spring Boot API backed by MySQL.

## Try the project

[Interactive customer and admin demo](https://customer-query-admin-staging.vercel.app/demo) · [Customer staging site](https://customer-query-web-staging.vercel.app/)

1. Open the demo and use the sample request or write a fictional one.
2. Select **Create ticket and open admin desk**, then **View** and **Assign to me**.
3. Type a reply or use the sample reply for the default request. Select **Resolve ticket** and **View as customer**.
4. Select **Reset demo** or refresh to discard the session.

The demo shares the authenticated dashboard’s table and ticket detail components. It simulates both roles in browser memory, makes no ticket API calls and grants no admin permissions. The separate customer staging site writes to the shared staging database. Its tickets do not appear in the demo. Use only fictional data.

For an interview walkthrough of authentication and persistence, the project owner can sign in privately and share the dashboard using synthetic records. To reproduce the real API workflow locally, follow [Run and verify](#run-and-verify). The isolated MySQL integration test signs in a temporary admin, verifies permissions, creates and resolves a ticket and checks customer access.

## Staging status

**Staging** passed the hosted ticket lifecycle on 2026-12-24. Render runs `fee55a3`. The two Vercel projects remain at `05d48f1` with identical frontend source. The test confirmed creation, assignment, customer tracking, closure, saved resolution and rejection of a mismatched email. Hosted mail stays disabled. The separate workstation test captured both notifications in Mailtrap. See the [release review](DEPLOYMENT.md#release-review) for production blockers.

**Previous local verification** included the full backend suite, both frontend builds and a local HTTP smoke test covering submission, login, assignment, resolution, tracking and logout through the two Next servers, the packaged Spring Boot API and disposable MySQL 8.0.42. Both SQL scripts passed separate smoke tests, including an upgrade from a minimal legacy schema.

The Docker image also passed a local smoke test on an isolated network with MySQL 8.0, synthetic records, a 512 MiB memory limit and UID 10001. The test verified a custom port, health, proxy key enforcement, admin authentication, submission, assignment, resolution and status lookup. Mail was disabled. The Docker build skips the two database tests, which ran separately in the local Maven suite.

**Customer submission** checks readiness on submit for up to 150 seconds. Only the read-only check retries. The form disables edits during submission, keeps the draft in memory on failure and clears it after a valid ticket receipt. Leaving the page before readiness cancels the pending write. If the POST response is lost, check with support before submitting again. The server does not deduplicate separate requests.

**Free local checks** require no mail account or cloud credentials. From `backend`, run `mvn -o "-Dtest=SmtpCaptureTests,TicketMailerTests,WorkflowTests" test` with JDK 25 and cached dependencies. For a disposable database recovery check, run `./staging/restore-test.ps1` from the repository root in PowerShell with Docker Desktop running and the local MySQL 8.0 image. See [recovery](DEPLOYMENT.md#recovery-rehearsal) and [email testing](DEPLOYMENT.md#email-rehearsal), including an optional Mailtrap Sandbox inbox check.

## Repository and runtime

| Location | Purpose | Requirements |
| --- | --- | --- |
| `backend` | Spring Boot 4.2.1, JPA, Spring Security, Auth0 java-jwt 4.6.2 | JDK 25 for Maven and runtime. Tested with Maven 3.9.12. Wrapper targets 3.9.14. |
| `backend/db` | Manual SQL scripts | Target MySQL 8 with InnoDB and utf8mb4. Validate against the actual server before rollout. |
| `frontend/apps/web` | Customer site on port 3000 | Next.js 16.5.3, React 19.3.1, npm |
| `frontend/apps/admin` | Admin site on port 3001 | Same versions, separate lockfile |

Next requires Node >=20.9.0 per the lockfile. Local checks used Node 22.16.0. Both apps need a server runtime for their API routes. Exclude the legacy `frontend-old` directory from builds.

## Configuration

For [staging setup](staging/README.md), use the three service templates and activate `staging,render` on Render. Either profile disables ticket emails even if the mail flag is set. Follow the [Render and Vercel checklist](DEPLOYMENT.md) before connecting hosting accounts.

Inject secrets through the hosting environment. Do not commit credentials or put them in browser variables. Spring reads process environment variables. Each Next app can use its own ignored `.env.local` for development.

| Scope | Variable | Value |
| --- | --- | --- |
| Backend | `SPRING_DATASOURCE_URL` | JDBC URL such as `jdbc:mysql://localhost:3306/customer_support_system`. Require verified TLS for remote connections. |
| Backend | `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` | Dedicated database account with only necessary application permissions |
| Backend | `JWT_SECRET` | Base64 of at least 32 cryptographically random bytes, separate per environment and shared across replicas |
| Backend | `SERVER_PORT` | Local default 8080. Render supplies `PORT` (default 10000). |
| Render and both Next servers | `API_PROXY_KEY` | Independent random 32-byte key encoded as Base64. Set the same value in all three hosting environments. Keep it out of browser variables. |
| Both Next servers | `API_BASE_URL` | Backend origin without trailing slash or /api, e.g. `http://localhost:8080` |
| Admin Next server | `ADMIN_ORIGIN` | Exact browser origin without trailing slash, e.g. `http://localhost:3001`. Set explicitly behind a proxy. |
| Backend | `MAIL_ENABLED` | Defaults to false. Enable only with a configured provider or isolated test sink. |
| Backend when enabled | `SMTP_HOST`, `SMTP_PORT` | Authenticated STARTTLS endpoint. Default port 587. Implicit TLS on 465 is not configured. |
| Backend when enabled | `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` | Provider credentials and verified sender address |

## Database and first login

1. Provision a separate test schema. Hibernate validates the schema on startup and will not create or update tables.
2. For an empty schema, review and apply [fresh.sql](backend/db/fresh.sql). For an existing installation, compare table definitions and review [upgrade.sql](backend/db/upgrade.sql) on a restored copy first. Use one path only. Neither script runs automatically.
3. Provision the first admin through a privileged database operator. Insert name, email, contact, creation time and a BCrypt hash in `admins.password`. Use a trusted offline encoder compatible with Spring BCrypt, cost 12, without an encoder prefix. Use a new password of at least 12 characters and at most 72 UTF-8 bytes. Never insert a plaintext password. Reset legacy accounts before exposure. Rotate any database credentials previously stored in Git.
4. Sign in at `/login` on the admin site. Only admins listed in the optional backend variable `ADMIN_OPERATOR_IDS` (comma-separated numeric admin IDs) can create accounts. Unset disables account creation. The page shell is public. The API enforces permissions.

## Run and verify

For a new checkout, dependency downloads require network access. After approval, use `npm ci` separately in each app, and resolve Maven dependencies with the normal build. The Maven wrapper can download Maven itself.

From `backend`, run `mvn verify` to test and package, then `java -jar target/backend-0.0.1-SNAPSHOT.jar` with the environment configured. Leave `RUN_DB_TESTS` unset to skip the MySQL integration test.

To include the HTTP integration test, create a disposable MySQL database named `support_test` and apply `backend/db/fresh.sql`. Point the datasource variables at that schema, supply a fresh test JWT key and set `RUN_DB_TESTS=true` for the Maven process. The test binds to loopback on a random port, disables mail, inserts synthetic records and deletes them after the workflow. Use a test account with SELECT, INSERT, UPDATE and DELETE on this schema only.

For an offline core check with cached dependencies, run the following from `backend`.

```powershell
mvn -o -B "-DcoreOnly" "-Dtest=AccessTests,WorkflowTests" test
```

This test profile excludes the mail adapter and its test and writes to `target/core-tests`. Never deploy its output. The normal Maven build includes Spring Mail even when delivery is disabled.

In separate terminals run `npm run dev -- -p 3000` from web and `npm run dev -- -p 3001` from admin. Check each app from its own directory with the installed dependencies.

```powershell
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js app --no-cache
npm run build -- --webpack
```

Run `node --test frontend/tests/proxy.test.cjs` from the repository root. It uses synthetic requests and fake upstream responses. For production use `npm start -- -p 3000` and `npm start -- -p 3001` behind HTTPS, or set the appropriate hosting ports.

## API and behavior

| Method and path | Access | Result |
| --- | --- | --- |
| GET /api/query/ready | Customer frontend only | Checks the API's public /healthz. Returns 204 when ready or 503 when unavailable. Does not check database connectivity. |
| POST /api/query | Public | Accepts name, email, contact and query. Returns ticketId. |
| POST /api/query/status | Public | Requires new random ticketId and matching email. Returns status and resolution only. |
| POST /api/admin/login | Public | Spring returns a signed JWT to the admin server. The browser receives an HttpOnly SameSite=Strict cookie, Secure in production. |
| POST /api/admin/logout | Admin frontend only | Clears the cookie. An issued token expires after 30 minutes and has no revocation list. |
| POST /api/admin/register | Approved operator | Creates a BCrypt-protected account. |
| GET /api/admin/tickets and /api/admin/tickets/{id} | Admin | Lists 25 newest-first summaries per zero-based page with X-Total-Count, or reads one full ticket without changing status. |
| POST /api/admin/tickets/{id}/claim | Admin | Assigns the caller and moves OPEN to IN_PROGRESS. |
| POST /api/admin/tickets/{id}/resolve | Admin | Requires message. Closes an unassigned ticket or one owned by the caller. |

The browser calls same-origin Next routes. Admin writes require matching Origin and JSON. Next forwards a Bearer token to Spring. The Render profile requires a server-only proxy key on every API request. Only GET /healthz is open without that key. There is no wildcard browser CORS policy.

Customers should save the random ticket ID. Old sequential IDs remain admin-only. Tracking does not prove mailbox ownership. Avoid sensitive resolution content until stronger identity checks are in place. There is one resolution per ticket, no conversation thread, reassignment UI or password reset service.

When enabled, ticket creation and closure queue a notification after commit. Two background workers handle SMTP with up to 100 waiting messages. Each message contains the ticket ID and tracking instructions. A connection failure before sending or a structured temporary SMTP rejection (4xx) allows up to two retries, after 12 and 30 seconds. Authentication failures, permanent rejections and ambiguous read timeouts stop immediately to limit duplicates.

Delivery is best effort. Backoff occupies a worker and messages can arrive out of order. A full queue drops the new notification. Restarts can lose pending work. Logs record failures without recipient addresses or message bodies. Monitor queue rejection and exhausted retries before enabling delivery. Use a persistent outbox if delivery must survive restarts.

See the [deployment plan](DEPLOYMENT.md) for remaining release checks and rollback.
