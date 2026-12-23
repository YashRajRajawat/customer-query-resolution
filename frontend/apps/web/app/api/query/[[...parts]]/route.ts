export const maxDuration = 120;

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
  const body = await request.text();
  if (body.length > 65536) return new Response(null, { status: 413 });
  const response = await fetch(base + "/api/query" + (path ? "/status" : ""), {
    method: "POST", headers, body, redirect: "error", signal: AbortSignal.timeout(100000)
  }).catch(() => null);
  if (!response || response.status >= 500 || response.headers.get("content-type")?.includes("text/html")) {
    return new Response(null, { status: 503 });
  }
  return new Response(response.body, { status: response.status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
