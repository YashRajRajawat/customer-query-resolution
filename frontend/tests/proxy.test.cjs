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
  new Function("require", "exports", result.outputText)(local, handlers);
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
const context = (...parts) => ({ params: Promise.resolve({ parts }) });
const post = (source = origin) => new admin.Request(origin + "/api/admin/login", {
  method: "POST", headers: { origin: source, "Content-Type": "application/json" }, body: "{}"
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
