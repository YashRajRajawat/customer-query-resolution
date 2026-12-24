// Run with Node 22 after both apps' dependencies are available.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

function loadRoute(file) {
  const path = resolve(__dirname, "../apps", file);
  const local = createRequire(path);
  const ts = local("typescript");
  const result = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  });
  const handlers = {};
  const imports = name => name === "../../guard"
    ? loadRoute(file.split("/")[0] + "/app/api/guard.ts") : local(name);
  new Function("require", "exports", result.outputText)(imports, handlers);
  return { ...handlers, Request: local("next/server").NextRequest };
}

const origin = "https://admin.example.invalid";
process.env.ADMIN_ORIGIN = origin;
process.env.API_BASE_URL = "https://api.example.invalid";
process.env.NODE_ENV = "production";
process.env.VERCEL = "1";
process.env.API_PROXY_KEY = "synthetic-proxy-key";
const admin = loadRoute("admin/app/api/admin/[...parts]/route.ts");
const web = loadRoute("web/app/api/query/[[...parts]]/route.ts");
const { submitQuery } = loadRoute("web/app/submit.ts");
const { createSample, updateSample } = loadRoute("admin/app/demo/workflow.ts");

test("reviewers can claim and close a sample ticket without changing another session", t => {
  const upstream = t.mock.method(globalThis, "fetch", () => assert.fail("unexpected network call"));
  const original = createSample("  Sample order  ");
  const second = createSample("Another order");
  assert.equal(original.status, "OPEN");
  assert.equal(original.query, "Sample order");
  const assigned = updateSample(original, "claim", "");
  assert.equal(assigned.status, "IN_PROGRESS");
  assert.equal(assigned.assignedAdminId, 1);
  assert.equal(updateSample(assigned, "resolve", "   "), assigned);
  const closed = updateSample(assigned, "resolve", "  Replaced  ");
  assert.equal(closed.status, "CLOSED");
  assert.equal(closed.resolution, "Replaced");
  assert.equal(updateSample(closed, "claim", ""), closed);
  assert.equal(updateSample(closed, "resolve", "New"), closed);
  assert.equal(second.status, "OPEN");
  assert.equal(second.resolution, null);
  assert.equal(upstream.mock.callCount(), 0);
});

test("sample data stays bounded and uses a non-deliverable customer address", () => {
  assert.equal(createSample("   "), null);
  assert.equal(createSample("x".repeat(4001)), null);
  const sample = createSample("Issue");
  assert.match(sample.customer.email, /@example\.invalid$/);
  assert.equal(updateSample(sample, "resolve", "x".repeat(4001)), sample);
});
const context = (...parts) => ({ params: Promise.resolve({ parts }) });
const post = (source = origin) => new admin.Request(origin + "/api/admin/login", {
  method: "POST", headers: { origin: source, "Content-Type": "application/json" }, body: "{}"
});

test("readiness checks only the fixed public endpoint and rejects wake-up HTML", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () => new Response("<html>Loading</html>"));
  assert.equal((await web.GET(post(), context("admin"))).status, 404);
  assert.equal(upstream.mock.callCount(), 0);
  assert.equal((await web.GET(post(), context("ready"))).status, 503);
  upstream.mock.mockImplementation(async () => new Response("ok"));
  const ready = await web.GET(post(), context("ready"));
  assert.equal(ready.status, 204);
  assert.equal(ready.headers.get("cache-control"), "no-store");
  for (const { arguments: [url, options] } of upstream.mock.calls) {
    assert.equal(url, "https://api.example.invalid/healthz");
    assert.equal(options.headers, undefined);
    assert.equal(options.body, undefined);
    assert.equal(options.redirect, "error");
  }
});

const ticketId = "TCK-00000000-0000-4000-8000-000000000000";
const ready = () => new Response(null, { status: 204 });
test("a sleeping backend gets only read probes until ready and exactly one write", async t => {
  t.mock.method(globalThis, "setTimeout", fn => fn());
  const phases = [];
  let attempts = 0;
  const requests = t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/api/query/ready") {
      assert.equal(options.body, undefined);
      return ++attempts === 1 ? new Response(null, { status: 503 }) : ready();
    }
    assert.equal(options.method, "POST");
    assert.equal(options.body, "{}");
    return Response.json({ ticketId });
  });
  assert.deepEqual(await submitQuery("{}", phase => phases.push(phase), new AbortController().signal), { ticket: ticketId });
  assert.deepEqual(phases, ["checking", "waking", "sending"]);
  assert.deepEqual(requests.mock.calls.map(c => c.arguments[0]), ["/api/query/ready", "/api/query/ready", "/api/query"]);
});

test("persistent downtime and navigation away both stop before POST", async t => {
  t.mock.method(globalThis, "setTimeout", fn => fn());
  const requests = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  const controller = new AbortController();
  const result = await submitQuery("{}", () => {}, controller.signal);
  assert.match(result.error, /Nothing was submitted/);
  assert.ok(requests.mock.callCount() <= 31);
  requests.mock.mockImplementation(async () => { controller.abort(); return ready(); });
  assert.match((await submitQuery("{}", () => {}, controller.signal)).error, /Nothing was submitted/);
  assert.ok(requests.mock.calls.every(c => c.arguments[0] === "/api/query/ready"));
});

test("ambiguous writes are never replayed or reported as successful", async t => {
  for (const respond of [() => { throw Error("timeout"); }, () => new Response(null, { status: 503 }),
    () => new Response("<html>"), () => Response.json({ ticketId: "unexpected" })]) {
    const requests = t.mock.method(globalThis, "fetch", async path => path.endsWith("/ready") ? ready() : respond());
    const result = await submitQuery("{}", () => {}, new AbortController().signal);
    assert.match(result.error, /may already exist/);
    assert.equal(requests.mock.callCount(), 2);
    requests.mock.restore();
  }
});

test("admin proxy protects writes and keeps the bearer token server-side", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () => new Response("test-token"));
  assert.equal((await admin.POST(post("https://other.invalid"), context("login"))).status, 403);
  assert.equal((await admin.GET(new admin.Request(origin), context("tickets"))).status, 401);
  assert.equal(upstream.mock.callCount(), 0);
  const login = await admin.POST(post(), context("login"));
  assert.deepEqual(await login.json(), { authenticated: true });
  assert.equal(upstream.mock.calls[0].arguments[1].headers.get("X-Proxy-Key"), "synthetic-proxy-key");
  const cookie = login.headers.get("set-cookie");
  for (const flag of ["HttpOnly", "Secure", "SameSite=strict"]) assert.ok(cookie.includes(flag));
  const request = new admin.Request(origin, { headers: { cookie: cookie.split(";")[0] } });
  await admin.GET(request, context("tickets"));
  assert.equal(upstream.mock.calls[1].arguments[1].headers.get("Authorization"), "Bearer test-token");
  const logout = await admin.POST(post(), context("logout"));
  assert.equal(logout.cookies.get("support_admin").value, "");
});

test("public proxy only passes query creation and tracking", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () => new Response("{}"));
  assert.equal((await web.POST(post(), context("admin"))).status, 404);
  await web.POST(post(), context());
  await web.POST(post(), context("status"));
  assert.equal(upstream.mock.calls[0].arguments[1].headers.get("X-Proxy-Key"), "synthetic-proxy-key");
  assert.deepEqual(upstream.mock.calls.map(c => c.arguments[0]), [
    "https://api.example.invalid/api/query", "https://api.example.invalid/api/query/status"
  ]);
});

test("hosted proxies fail closed and never treat a cold-start page as a login", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () =>
    new Response("Loading", { headers: { "content-type": "text/html" } }));
  delete process.env.API_PROXY_KEY;
  try {
    assert.equal((await web.POST(post(), context())).status, 503);
    assert.equal((await admin.POST(post(), context("login"))).status, 503);
    assert.equal(upstream.mock.callCount(), 0);
  } finally {
    process.env.API_PROXY_KEY = "synthetic-proxy-key";
  }
  const login = await admin.POST(post(), context("login"));
  assert.equal(login.status, 503);
  assert.equal(login.headers.has("set-cookie"), false);
});

test("both standalone deployments enforce the same streamed byte limit", async t => {
  const source = app => readFileSync(resolve(__dirname, "../apps", app, "app/api/guard.ts"), "utf8");
  assert.equal(source("admin"), source("web"));
  const upstream = t.mock.method(globalThis, "fetch", async () => new Response("{}"));
  for (const [route, parts] of [[admin, context("login")], [web, context()]]) {
    for (const [length, body] of [["65537", "{}"], ["2", "é".repeat(33000)]]) {
      const request = new admin.Request(origin, { method: "POST", body,
        headers: { origin, "Content-Type": "application/json", "Content-Length": length,
          "x-vercel-forwarded-for": "192.0.2.9" } });
      assert.equal((await route.POST(request, parts)).status, 413);
    }
  }
  assert.equal(upstream.mock.callCount(), 0);
});

test("fixed windows isolate callers, actions and expiry", t => {
  const { throttle } = loadRoute("web/app/api/guard.ts");
  const clock = t.mock.method(Date, "now", () => 60000);
  const client = ip => new Request(origin, { headers: { "x-vercel-forwarded-for": ip } });
  const a = client("192.0.2.1");
  assert.equal(throttle(a, "login", 1), undefined);
  const denied = throttle(a, "login", 1);
  assert.equal(denied.status, 429);
  assert.equal(denied.headers.get("retry-after"), "60");
  assert.equal(throttle(a, "create", 1), undefined);
  assert.equal(throttle(client("192.0.2.2"), "login", 1), undefined);
  clock.mock.mockImplementation(() => 120000);
  assert.equal(throttle(a, "login", 1), undefined);
});

test("admin list forwards only valid page numbers and the total", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () =>
    new Response("[]", { headers: { "X-Total-Count": "32" } }));
  const list = page => admin.GET(new admin.Request(origin + "/?page=" + page + "&ignored=1",
    { headers: { cookie: "support_admin=dummy" } }), context("tickets"));
  assert.equal((await list("-1")).status, 400);
  assert.equal((await list("1")).headers.get("x-total-count"), "32");
  assert.equal(upstream.mock.callCount(), 1);
  assert.equal(upstream.mock.calls[0].arguments[0], "https://api.example.invalid/api/admin/tickets?page=1");
});
