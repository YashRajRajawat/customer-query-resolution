# Deployment plan

**Hold release** until the checks below pass. No hosting provider, domain or production database has been selected in this repository.

## 1. Validate the release candidate

- Preserve the current feature branch changes for review. Check for sensitive data before committing. Rotate any previously tracked database passwords and review repository history with the owner.
- Approve Maven dependency resolution for Spring Boot Starter Mail 4.0.5 and its transitive dependencies. Run the full test and package commands in the [README](README.md). Confirm TicketMailerTests passes using its fake sender. Never publish a core-only build.
- Build both Next apps from separate lockfiles on a clean runner. Verify dependency advisories before release. Record the exact revision and immutable artifact versions.

## 2. Rehearse database changes

- Use an isolated MySQL 8 instance with synthetic data. For existing installations, inspect SHOW CREATE TABLE for all three tables and compare the scripts with the actual schema. Check for missing customers, null or duplicate ticket IDs, null queries, invalid statuses and oversized data.
- Back up before migration and test restoration. Pause writes for the upgrade. MySQL DDL can commit independently. Apply the reviewed script with a migration account, then switch to a restricted runtime account.
- Reset legacy plaintext passwords and bootstrap an administrator as described in the README. Verify schema validation, transaction behavior and the opt-in application context test on the disposable instance. Never point tests at production.

## 3. Configure staging

- Deploy the normal Java artifact to a private service reachable only by the Next servers. Inject the database settings and JWT signing key. Restrict database ingress, use encrypted connections and keep backups encrypted.
- Run each Next server at its own HTTPS origin with API_BASE_URL set to the private backend. Set ADMIN_ORIGIN to the external admin origin. Preserve the browser Origin header. Disable shared caching for API responses.
- Enforce request size limits and rate limits at the edge for login, query creation and tracking. Monitor authentication failures, API latency, 5xx responses, database capacity and mail failures. Redact tokens, cookies, query bodies and personal data.
- Start with MAIL_ENABLED=false. For mail testing use only a controlled STARTTLS-capable capture service with synthetic recipients. Verify the two notifications, TLS failure handling and committed tickets after simulated delivery failure. Real delivery requires separate approval, verified sender configuration and provider limits.

## 4. Acceptance checks

1. Submit a query, save the ID and look it up. Try a mismatched email, an old sequential ID and an unknown ID. Confirm no customer data leaks.
2. Confirm anonymous ticket access and admin registration fail. Check wrong passwords, login, expiry, logout, a second admin and rejection of cross-origin writes.
3. Read an OPEN ticket without changing it. Claim it and test concurrent claims from another admin. Resolve it once, check the customer result, then retry and verify no duplicate close notification.
4. Restart the API and confirm persistence. Test backup recovery. Decide whether mailbox verification, reassignment, conversation history, paging and durable email retries are needed before launch.

## 5. Release and rollback

Obtain explicit approval before pushing, deploying or enabling real mail. Schedule a write pause, take a final snapshot, migrate, start the API and verify it before routing traffic to the two frontends. Keep mail off until approved. Repeat smoke checks and monitor errors.

On failure, stop new writes and disable mail. Restore compatible application versions together. If schema rollback is required, restore the tested snapshot into a separate database and reconcile later writes before switching traffic. Do not expose a prior version that accepts plaintext credentials or lacks admin authorization. Keep the service closed until a safe version is available.
