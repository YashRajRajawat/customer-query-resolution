export async function POST(request: Request, context: { params: Promise<{ parts?: string[] }> }) {
  const path = (await context.params).parts?.join("/") || "";
  if (path && path !== "status") return new Response(null, { status: 404 });
  if (request.headers.get("content-type") !== "application/json") return new Response(null, { status: 415 });
  const base = process.env.API_BASE_URL;
  if (!base) return new Response(null, { status: 503 });
  const response = await fetch(base + "/api/query" + (path ? "/status" : ""), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: await request.text(), redirect: "error", signal: AbortSignal.timeout(20000)
  });
  return new Response(response.body, { status: response.status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
