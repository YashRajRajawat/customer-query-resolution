import { NextRequest, NextResponse } from "next/server";
import { readBody, throttle } from "../../guard";

type Context = { params: Promise<{ parts: string[] }> };
const cookie = "support_admin";
export const maxDuration = 120;

async function proxy(request: NextRequest, context: Context) {
  const path = (await context.params).parts.join("/");
  const post = request.method === "POST";
  if (process.env.VERCEL && !process.env.ADMIN_ORIGIN) return new Response(null, { status: 503 });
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
    : /^(permissions|tickets(\/TCK-[a-zA-Z0-9-]+)?)$/;
  if (!allowed.test(path)) return new Response(null, { status: 404 });
  const token = request.cookies.get(cookie)?.value;
  if (!token && path !== "login") return new Response(null, { status: 401 });
  const base = process.env.API_BASE_URL;
  const key = process.env.API_PROXY_KEY;
  if (!base || (process.env.VERCEL && !key) || (key && !base.startsWith("https://"))) {
    return new Response(null, { status: 503 });
  }
  const headers = new Headers({ "Content-Type": "application/json" });
  if (key) headers.set("X-Proxy-Key", key);
  if (path !== "login") headers.set("Authorization", "Bearer " + token);
  if (post) {
    const limited = throttle(request, path === "login" ? "login" : "writes", path === "login" ? 8 : 60);
    if (limited) return limited;
  }
  const page = path === "tickets" ? request.nextUrl.searchParams.get("page") : null;
  if (page !== null && !/^(0|[1-9]\d{0,4}|100000)$/.test(page)) return new Response(null, { status: 400 });
  const body = post ? await readBody(request) : undefined;
  if (body instanceof Response) return body;
  const upstream = await fetch(base + "/api/admin/" + path + (page ? "?page=" + page : ""), {
    method: request.method, headers, body,
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(100000)
  }).catch(() => null);
  if (!upstream || upstream.status >= 500 || upstream.headers.get("content-type")?.includes("text/html")) {
    return new Response(null, { status: 503 });
  }
  if (path === "login" && upstream.ok) {
    const response = NextResponse.json({ authenticated: true });
    response.cookies.set(cookie, await upstream.text(), {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "strict", path: "/", maxAge: 1800
    });
    return response;
  }
  const total = upstream.headers.get("x-total-count");
  return new Response(upstream.body, { status: upstream.status, headers: {
    ...(path === "tickets" && total ? { "X-Total-Count": total } : {}),
    "Content-Type": upstream.headers.get("content-type") || "text/plain", "Cache-Control": "no-store"
  }});
}

export { proxy as POST, proxy as GET };
