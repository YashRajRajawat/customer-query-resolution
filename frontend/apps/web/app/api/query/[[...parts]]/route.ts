import { readBody, throttle } from "../../guard";

export const maxDuration = 120;

// Only probe the public health endpoint. Never forward customer data or the proxy key.
export async function GET(_request: Request, context: { params: Promise<{ parts?: string[] }> }) {
  if ((await context.params).parts?.join("/") !== "ready") return new Response(null, { status: 404 });
  const limited = throttle(_request, "ready", 45);
  if (limited) return limited;
  const base = process.env.API_BASE_URL;
  const key = process.env.API_PROXY_KEY;
  const unavailable = () => new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!base || (process.env.VERCEL && !key) || (key && !base.startsWith("https://"))) return unavailable();
  try {
    const response = await fetch(base + "/healthz", {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(25000)
    });
    if (response.status === 200 && (await response.text()).trim() === "ok") {
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }
  } catch {
    // A sleeping instance may take longer than one probe.
  }
  return unavailable();
}

export async function POST(request: Request, context: { params: Promise<{ parts?: string[] }> }) {
  const path = (await context.params).parts?.join("/") || "";
  if (path && path !== "status") return new Response(null, { status: 404 });
  if (request.headers.get("content-type") !== "application/json") return new Response(null, { status: 415 });
  const base = process.env.API_BASE_URL;
  const key = process.env.API_PROXY_KEY;
  if (!base || (process.env.VERCEL && !key) || (key && !base.startsWith("https://"))) {
    return new Response(null, { status: 503 });
  }
  const headers = new Headers({ "Content-Type": "application/json" });
  if (key) headers.set("X-Proxy-Key", key);
  const limited = throttle(request, path || "create", path ? 30 : 6);
  if (limited) return limited;
  const body = await readBody(request);
  if (body instanceof Response) return body;
  const response = await fetch(base + "/api/query" + (path ? "/status" : ""), {
    method: "POST", headers, body, redirect: "error", signal: AbortSignal.timeout(100000)
  }).catch(() => null);
  if (!response || response.status >= 500 || response.headers.get("content-type")?.includes("text/html")) {
    return new Response(null, { status: 503 });
  }
  return new Response(response.body, { status: response.status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
