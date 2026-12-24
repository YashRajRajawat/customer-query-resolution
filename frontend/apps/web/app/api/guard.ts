// The two Vercel roots build independently. Keep the guards identical.
const buckets = new Map<string, number>();
let minute = 0;

export function throttle(request: Request, action: string, limit: number) {
  const now = Math.floor(Date.now() / 60000);
  if (now !== minute) {
    buckets.clear();
    minute = now;
  }
  // Trust only the managed proxy. Local servers share one bucket per action.
  const source = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for") : null;
  const key = action + ":" + (source?.slice(0, 64) || "local");
  const count = buckets.get(key) || 0;
  if (count >= limit || (!count && buckets.size >= 10000)) {
    return new Response(null, { status: 429, headers: {
      "Retry-After": String(60 - Math.floor(Date.now() / 1000) % 60), "Cache-Control": "no-store"
    } });
  }
  buckets.set(key, count + 1);
}

export async function readBody(request: Request) {
  const max = 65536;
  const tooLarge = () => new Response(null, { status: 413 });
  if (Number(request.headers.get("content-length")) > max) return tooLarge();
  if (request.headers.has("content-encoding")) return new Response(null, { status: 415 });
  if (!request.body) return new Response(null, { status: 400 });
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return body + decoder.decode();
      size += value.byteLength;
      if (size > max) {
        void reader.cancel().catch(() => {});
        return tooLarge();
      }
      body += decoder.decode(value, { stream: true });
    }
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    reader.releaseLock();
  }
}
