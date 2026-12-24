# Deployment plan

**Hold production release.** The personal staging demo is live on Render Free, two Vercel Hobby projects and TiDB Cloud Starter. Use the existing projects for subsequent staging releases. The provisioning instructions below are for rebuilding the environment.

## Release review

### Reviewer access

Share the admin staging site's `/demo` route. The walkthrough uses isolated React state and the same table and detail views as the signed-in app. It never signs in, loads shared tickets or sends email. No demo credentials, operator allowlist entries or database changes are required. Keep reviewer data fictional. After a frontend release, verify the demo in a fresh tab, check that refresh resets it and confirm that the private dashboard still requires login.

### Database readiness probe

Pending backend deployment after `fee55a3`. Keep Render's public liveness check at `/healthz`. The new Render-only `GET /readyz` requires the existing server-side `X-Proxy-Key` header. It checks that the database can read the ticket ID column with a zero-row query. Expect 204 on success, 403 without the key and 503 for database errors. Responses omit database details. Keep the key out of browsers and public monitoring tools. This probe does not test writes, email or backup recovery. No monitor has been enabled.

### Staging acceptance on 2026-12-24

**Passed for synthetic staging use.** [Render deployment](https://dashboard.render.com/web/srv-dclq58afngtc73df4m50/deploys/dep-dcmgl2142hec73ei44fg) went live at `fee55a3` with both `render` and `staging` active. Startup took about 101 seconds. Both Vercel staging projects showed Ready at `05d48f1`. The frontend tree is unchanged between these commits. No database migration was needed.

- The API health endpoint returned `ok`. Anonymous ticket-list requests returned 403 directly and 401 via the admin proxy. Both firewall rules below were enabled. The check inspected settings without generating a burst.
- One synthetic submission produced one dashboard row. Both portals showed Open, In Progress and Closed. Whitespace alone could not enable resolution. The saved text matched after an admin reload and a fresh customer lookup. A wrong email returned no match before and after closure.
- The release passed 17 backend tests including two disposable MySQL checks, 14 Node tests, both frontend builds, lint and type checks. The separate Mailtrap run captured both messages from the workstation. A local SMTP server exercised a 451 rejection and successful retry. Neither test establishes real delivery from Render.
- For a backend regression, manually redeploy the previous known-good staging commit `0b4bed4` on the same service. Preserve both profiles, leave mail disabled and check health, anonymous access and a saved test ticket. This rollback was not exercised.

### Production decision

Keep real customer data and production traffic off this stack. [Render Free](https://render.com/docs/free) sleeps after 15 idle minutes and Render advises against production use. [Vercel Hobby terms, section 4](https://vercel.com/legal/terms) restrict usage to personal or non-commercial projects. Establish suitable hosting and an availability target before a business launch.

1. Verify a separate production database, least-privilege accounts, distinct secrets and allowed origins. Review historical credential exposure and document rotations. Check the controls in the table below.
2. Rehearse a TiDB restore to a separate approved target, document recovery time and acceptable data loss, and test alerts for API errors, database failures and resource limits. The current health endpoint returns a constant response. Include a separate database-dependent check.
3. Rescan the exact release artifact, review dependencies and rehearse rollback. The older local image scan below cannot certify this Render image.
4. Decide whether launch requires email. The Docker entrypoint forces the render profile, so setting MAIL_ENABLED alone cannot enable delivery. For a mail-enabled release, design a separate production configuration, verify sender and transport access, and address loss of in-memory work on restart or queue saturation. Keep both staging exclusions intact.

| Priority | Finding and required evidence |
| --- | --- |
| Before production | Spring Boot [4.2.1](https://spring.io/projects/spring-boot/) is beyond the affected range of [CVE-2026-40973](https://spring.io/security/cve-2026-40973/). Review remaining Ubuntu findings and rescan the exact release artifact. |
| Before public traffic | Review global abuse protection. Each proxy process enforces a 64 KiB streamed body cap and fixed minute windows by [Vercel client IP](https://vercel.com/docs/headers/request-headers). Limits are 45 readiness checks, 6 creations, 30 lookups, 8 logins and 60 other protected writes excluding logout. Local clients share buckets. Windows reset on instance restart. The dashboard returns 25 summaries per page. |
| Before real data | Verify separate production credentials, TLS identity, grants, ingress allowlists, log redaction, alerts, retention and a timed restore rehearsal. Keep ADMIN_OPERATOR_IDS unset unless numeric operator IDs have been explicitly approved. Logout clears the cookie but an issued JWT remains valid until expiry. For emergency global revocation rotate JWT_SECRET across all replicas and require fresh login. |
| Before sensitive replies | Ticket ID and email provide lookup only. Require stronger customer authentication for confidential replies. Define how support reconciles lost receipts. Add server-side idempotency before enabling write retries. |

Existing controls include BCrypt cost 12, 30-minute signed tokens, secure HttpOnly SameSite cookies on hosted builds, admin origin checks, restricted proxy routes, the Render proxy key and optimistic locking on ticket updates.

### Runtime image scans, 2026-12-24

| Local image | Critical | High | Medium | Low |
| --- | ---: | ---: | ---: | ---: |
| Previous `154475641dae` | 0 | 3 | 52 | 5 |
| Patched `951e53ddf364` | 0 | 0 | 37 | 5 |

Trivy inventoried 108 Ubuntu and 84 Java packages in the patched runtime. All remaining findings were Ubuntu packages without a listed fixed version at scan time. Rebuild with refreshed base layers and rescan as fixes become available. The local report is ignored at `backend/target/review-trivy.json` until the next clean build. Render builds independently. This check excludes build-only dependencies.

- The Dockerfile upgrades Ubuntu runtime packages and enforces [USN-9867-1](https://ubuntu.com/security/notices/USN-9867-1) minimums for login and passwd.
- [Auth0 java-jwt 4.6.2](https://github.com/auth0/java-jwt) replaces the affected [JJWT dependency](https://www.cve.org/CVERecord?id=CVE-2026-142242). Keep the same Base64 JWT_SECRET. The server selects HS256, HS384 or HS512 using the existing key length, verifies the issuer, checks timestamps and only accepts positive numeric admin IDs. No schema change is required.

### Staging acceptance for the submission change

1. Deploy Render first and then both existing Vercel projects from the same reviewed revision. Preserve the existing server variables. Keep both mail exclusions and leave SMTP unset.
2. After [Render Free](https://render.com/docs/free) spins down, submit one uniquely labelled synthetic query using an example.invalid address. Avoid warming the API separately. Check that progress appears, repeated clicks are blocked and the browser sends only readiness GETs before a single creation POST.
3. Confirm one dashboard row, then verify assignment and closure in both portals. Repeat with the backend warm. A health response only proves the process is serving HTTP.
4. With mocked upstream responses, verify persistent unavailability sends no POST and a lost POST response preserves the draft with a duplicate warning. Never automatically resubmit. Roll back the customer deployment to the prior working Vercel build on regression. This change needs no schema migration.

### Staging firewall

Each Vercel Hobby project has one enabled [rate limit](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting). Both use the IP address, a fixed 60-second window and HTTP 429. The web rule matches POST exactly at `/api/query` (6 requests). The admin rule matches POST exactly at `/api/admin/login` (8 requests). These settings are external to Git. Counters are regional. Probes and status lookups retain the application limits. Inspect Firewall → Rules before rolling out another environment. Check traffic and shared-IP false positives before adjusting limits.

### Recovery rehearsal

1. In TiDB Cloud select the staging instance, then Data → Backup. Check for a recent Succeeded snapshot and its expiration in UTC. Free MySQL-compatible Starter [retains automatic backups for one day](https://docs.pingcap.com/tidbcloud/backup-and-restore-serverless/). The console showed a successful snapshot from 2026-12-23 18:00:30 UTC, expiring 24 hours later. Always check the current snapshot before maintenance.
2. From the repository root run `./staging/restore-test.ps1` with PowerShell and a cached Docker `mysql:8.0` image. It starts a network-disabled disposable container, creates synthetic records, dumps one schema into another, verifies the linked ticket and checks the tables. The local run passed all three table checks and took 1.924 seconds for the small dump and restore. It does not prove TiDB recovery time.
3. A cloud restore requires a separate target instance and approval. Check quota, price and network policy before creating anything. Never switch the application to a rehearsal target. Compare schema, row counts, ticket ownership, resolution and access grants. Record elapsed time and potential data loss before approving a recovery plan.

### Email rehearsal

Keep `MAIL_ENABLED=false`, both staging profiles active and SMTP variables absent on Render. [Render Free blocks standard outbound SMTP ports](https://render.com/docs/free).

Run `mvn -o "-Dtest=SmtpCaptureTests,TicketMailerTests,WorkflowTests" test` from backend with cached dependencies and JDK 25. The test-only SMTP listener binds to 127.0.0.1 on a random port. It uses a temporary keytool certificate and test-scoped trust, accepts STARTTLS and synthetic authentication, checks both message envelopes and exact content in memory and has no relay. Spring transaction callbacks use a test transaction manager with no database. Events outside a transaction and rolled-back events produce no mail. The capture server returns a temporary 451 on the first resolution attempt. The mailer retries and the server accepts exactly one receipt and one resolution. The test runs the worker inline for deterministic assertions. Separate workflow tests check that assignment and repeat closure do not emit extra notifications. Fake-sender tests cover failure handling and staging exclusions.

#### Optional hosted inbox

1. Use a dedicated, empty [Mailtrap Email Sandbox](https://mailtrap.io/sandboxes) on the free plan. Leave automatic forwarding off. Avoid Live Sending and manual forwarding.
2. Open the sandbox and choose [Integration → SMTP](https://docs.mailtrap.io/email-sandbox/setup/sandbox-smtp-integration). Check the host and use only the sandbox SMTP username and password in the masked prompts.
3. From the repository root in Windows PowerShell run `.\staging\mailtrap.ps1` for `sandbox.smtp.mailtrap.io` or `.\staging\mailtrap.ps1 -Region EU` for `sandbox.smtp.eu.mailtrap.io`. Stop for any other host. Maven uses cached dependencies. The test connects over STARTTLS on port 2525 with synthetic addresses and a random ID. Credentials are available to the script and child processes during the run and cleared from the shell in a finally block.
4. Allow 12 seconds between submissions. Check for **Support ticket received** and **Support ticket resolved** addressed to `tester@example.invalid` with the printed ticket ID. Confirm both contain only the ID and tracking instructions. A successful pair uses two sandbox messages. The runner waits for retries before reporting success or failure.
5. If only the receipt arrived, refresh the inbox before retrying. To submit just the missing resolution, append `-ResolveOnly TCK-...` to the script command using the complete synthetic ID from that receipt. Keep the same region. Skip the retry if both messages arrived.

This test runs from the workstation. It does not verify Render connectivity, real mailbox delivery or retry guarantees. Keep credentials out of Git, chat and hosting dashboards.

## 1. Validate the release candidate

- Check the release diff for sensitive data. Rotate any previously tracked database passwords and review repository history with the owner.
- Both apps pin Next.js 16.5.3, which includes the [December security fixes](https://nextjs.org/blog/december-2026-security-release), and React 19.3.1. Recheck current advisories and run `npm audit` in each app before release. ESLint 9 is out of support. Upgrade the lint plugins and ESLint together when their peer requirements allow it.
- Run the full Maven verification in the [README](README.md) with the isolated database tests enabled. The security update passed all 13 tests, including the loopback SMTP capture, signing policy, session validation and both MySQL tests. Never publish a core-only build.
- Run `node --test staging/check.test.mjs frontend/tests/proxy.test.cjs` from the repository root. Use the [staging templates](staging/README.md) with synthetic values to rehearse configuration.
- Validate the image on an isolated Docker runner with `docker build -t support-api:check backend`. The build uses Java 25 and the Maven wrapper. It downloads build dependencies and runs tests without the opt-in database suite. Keep application secrets out of Docker build arguments. The runtime runs as UID 10001. Check startup under the free plan's memory limit before accepting traffic.
- Build both Next apps from separate lockfiles on a clean runner. Verify dependency advisories before release. Record the exact revision and immutable artifact versions.

## 2. Rehearse database changes

- Use an isolated MySQL 8 instance with synthetic data. For existing installations, inspect SHOW CREATE TABLE for all three tables and compare the scripts with the actual schema. Check for missing customers, null or duplicate ticket IDs, null queries, invalid statuses and oversized data.
- Back up before migration and test restoration. Pause writes for the upgrade. MySQL DDL can commit independently. Apply the reviewed script with a migration account, then switch to a restricted runtime account.
- Reset legacy plaintext passwords and bootstrap an administrator as described in the README. Verify schema validation, transaction behavior and the opt-in application context test on the disposable instance. Never point tests at production.

## 3. Configure staging

Follow the [staging preparation guide](staging/README.md) first. The steps below require separate deployment approval.

### Render API

1. Review the exact Git revision and [render.yaml](render.yaml). Use a region near the TiDB instance. The [Blueprint](https://render.com/docs/blueprint-spec) uses the backend directory as the Docker context. Disable automatic Blueprint sync in the dashboard as well as Git auto-deploys. Do not add a Render database.
2. Enter the three datasource values, JWT_SECRET and API_PROXY_KEY when prompted. Use the full TiDB application username, verified TLS, a new JWT key and a separate proxy key. Keep both keys stable across restarts. The Blueprint sets SPRING_PROFILES_ACTIVE to staging,render and MAIL_ENABLED to false. Leave SMTP settings absent.
3. In the Render service's Connect menu, find [outbound IP ranges](https://render.com/docs/outbound-ip-addresses). Restrict TiDB public endpoint access to those ranges and any separately authorized operator IPs. These ranges are shared with other Render customers. Retain account restrictions and TLS. If the first startup races firewall setup, retry after adding the ranges. Never open all addresses as a workaround.
4. Capture the assigned HTTPS origin. GET /healthz should return 200 and a plain ok response. This checks HTTP liveness only. A direct API request without X-Proxy-Key should return 403. Use the customer and admin portals to verify actual database access. The proxy key protects the public Render URL and admin requests still require JWT authorization.
5. [Render Free](https://render.com/docs/free) can sleep after 15 idle minutes. The Next routes allow up to 100 seconds for a response and reject HTML wake-up pages. Check the service before resubmitting a timed-out ticket because it may already exist. Never automatically replay a write.

### Vercel portals

Create [two projects from the same repository](https://vercel.com/docs/monorepos) at the reviewed revision. Use the Next.js preset, Node 22.x, npm and the committed vercel.json in each root. Use one stable staging URL per app. Vercel calls the default deployment environment Production even when these projects serve only staging. Keep these secrets out of untrusted previews.

| Project | Root directory | Server variables |
| --- | --- | --- |
| Customer | `frontend/apps/web` | API_BASE_URL, API_PROXY_KEY |
| Admin | `frontend/apps/admin` | API_BASE_URL, API_PROXY_KEY, ADMIN_ORIGIN |

Set API_BASE_URL to the HTTPS Render origin without a trailing slash or /api. Match API_PROXY_KEY to Render. Set ADMIN_ORIGIN to the exact stable admin HTTPS origin without a trailing slash. If the assigned admin domain differs, correct it and rebuild before testing login. Never put database credentials, JWT_SECRET or SMTP settings in Vercel. Keep Fluid Compute enabled for the 120-second route configuration. Git-triggered deployments are [disabled](https://vercel.com/docs/project-configuration/git-configuration) in each vercel.json. Use explicitly approved manual releases.

### Before opening access
- Enforce request size limits and rate limits at the edge for login, query creation and tracking. Monitor authentication failures, API latency, 5xx responses, database capacity and mail failures. Redact tokens, cookies, query bodies and personal data.
- Keep both profiles enabled and MAIL_ENABLED=false. Both profiles exclude the ticket mailer. Render Free blocks standard SMTP ports. Use fake-sender tests here. Use the isolated SMTP capture or the optional Mailtrap sandbox above for transport tests. Real delivery requires separate approval and verified sender configuration.

## 4. Acceptance checks

1. Submit a query, save the ID and look it up. Try a mismatched email, an old sequential ID and an unknown ID. Confirm no customer data leaks.
2. Confirm anonymous ticket access and admin registration fail. Check wrong passwords, login, expiry, logout, a second admin and rejection of cross-origin writes.
3. Read an OPEN ticket without changing it. Claim it and test concurrent claims from another admin. Resolve it once, check the customer result, then retry and verify no duplicate close notification.
4. Restart the API and confirm persistence. Test backup recovery. Decide whether mailbox verification, reassignment, conversation history, paging and durable email retries are needed before launch.

## 5. Release and rollback

Obtain explicit approval before pushing, deploying or enabling real mail. Schedule a write pause, take a final snapshot, migrate, start the API and verify it before routing traffic to the two frontends. Keep mail off until approved. Repeat smoke checks and monitor errors.

On failure, stop new writes and disable mail. Restore compatible application versions together. If schema rollback is required, restore the tested snapshot into a separate database and reconcile later writes before switching traffic. Do not expose a prior version that accepts plaintext credentials or lacks admin authorization. Keep the service closed until a safe version is available.
