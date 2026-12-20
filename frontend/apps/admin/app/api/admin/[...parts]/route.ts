import { NextRequest, NextResponse } from "next/server";

type Context = { params: Promise<{ parts: string[] }> };
const cookie = "support_admin";

async function proxy(request: NextRequest, context: Context) {
  const path = (await context.params).parts.join("/");
  const post = request.method === "POST";
  if (post && (request.headers.get("origin") !== (process.env.ADMIN_ORIGIN || request.nextUrl.origin)
      || request.headers.get("content-type") !== "application/json")) {
    return new Response(null, { status: 403 });
  }
  if (post && path === "logout") {
    const response = new NextResponse(null, { status: 204 });
    response.cookies.delete(cookie);
    return response;
  }
  const allowed = post ? /^(login|register|tickets\/TCK-[a-zA-Z0-9-]+\/(claim|resolve))$/
    : /^tickets(\/TCK-[a-zA-Z0-9-]+)?$/;
  if (!allowed.test(path)) return new Response(null, { status: 404 });
  const token = request.cookies.get(cookie)?.value;
  if (!token && path !== "login") return new Response(null, { status: 401 });
  const base = process.env.API_BASE_URL;
  if (!base) return new Response(null, { status: 503 });
  const headers = new Headers({ "Content-Type": "application/json" });
  if (path !== "login") headers.set("Authorization", "Bearer " + token);
  const upstream = await fetch(base + "/api/admin/" + path, {
    method: request.method, headers, body: post ? await request.text() : undefined,
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20000)
  });
  if (path === "login" && upstream.ok) {
    const response = NextResponse.json({ authenticated: true });
    response.cookies.set(cookie, await upstream.text(), {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "strict", path: "/", maxAge: 1800
    });
    return response;
  }
  return new Response(upstream.body, { status: upstream.status, headers: {
    "Content-Type": upstream.headers.get("content-type") || "text/plain", "Cache-Control": "no-store"
  }});
}

export { proxy as POST, proxy as GET };
