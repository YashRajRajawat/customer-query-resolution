# Deployment plan

**Hold release.** The target is a personal staging demo on Render Free, two Vercel Hobby projects and the existing TiDB Cloud Starter database. No live service or production database is configured in Git. Creating a Blueprint or importing a Vercel project can trigger an initial deployment. Wait for approval before doing either.

## 1. Validate the release candidate

- Check the release diff for sensitive data. Rotate any previously tracked database passwords and review repository history with the owner.
- Both apps pin Next.js 16.5.3, which includes the [December security fixes](https://nextjs.org/blog/december-2026-security-release), and React 19.3.1. Recheck current advisories and run `npm audit` in each app before release. ESLint 9 is out of support. Upgrade the lint plugins and ESLint together when their peer requirements allow it.
- Run the full Maven verification in the [README](README.md) with the isolated database test enabled. Confirm eight tests pass, including the Render access checks and fake mail sender. Never publish a core-only build.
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
- Keep both profiles enabled and MAIL_ENABLED=false. Both profiles exclude the ticket mailer. Render Free blocks standard SMTP ports. Use fake-sender tests here. Any future SMTP transport test needs a separate isolated test environment with capture-only delivery. Real delivery requires separate approval and verified sender configuration.

## 4. Acceptance checks

1. Submit a query, save the ID and look it up. Try a mismatched email, an old sequential ID and an unknown ID. Confirm no customer data leaks.
2. Confirm anonymous ticket access and admin registration fail. Check wrong passwords, login, expiry, logout, a second admin and rejection of cross-origin writes.
3. Read an OPEN ticket without changing it. Claim it and test concurrent claims from another admin. Resolve it once, check the customer result, then retry and verify no duplicate close notification.
4. Restart the API and confirm persistence. Test backup recovery. Decide whether mailbox verification, reassignment, conversation history, paging and durable email retries are needed before launch.

## 5. Release and rollback

Obtain explicit approval before pushing, deploying or enabling real mail. Schedule a write pause, take a final snapshot, migrate, start the API and verify it before routing traffic to the two frontends. Keep mail off until approved. Repeat smoke checks and monitor errors.

On failure, stop new writes and disable mail. Restore compatible application versions together. If schema rollback is required, restore the tested snapshot into a separate database and reconcile later writes before switching traffic. Do not expose a prior version that accepts plaintext credentials or lacks admin authorization. Keep the service closed until a safe version is available.
