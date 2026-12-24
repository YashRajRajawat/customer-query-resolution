export type Phase = "checking" | "waking" | "sending";
type Result = { ticket: string } | { error: string };

export async function submitQuery(body: string, progress: (phase: Phase) => void, cancel: AbortSignal): Promise<Result> {
  progress("checking");
  const deadline = AbortSignal.any([cancel, AbortSignal.timeout(150000)]);
  for (let attempt = 0; ; attempt++) {
    if (attempt) {
      progress("waking");
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
    if (deadline.aborted) return { error: "Connection check stopped. Nothing was submitted." };
    const ready = await fetch("/api/query/ready", {
      cache: "no-store", redirect: "error",
      signal: AbortSignal.any([deadline, AbortSignal.timeout(30000)])
    }).catch(() => null);
    if (ready?.status === 204 && !deadline.aborted) break;
    if (deadline.aborted || attempt >= 30 || ready?.status === 429) {
      return { error: "The service is unavailable. Nothing was submitted. Your draft is here. Try again in a minute." };
    }
  }

  // A failed response can follow a successful commit. Never replay a write.
  progress("sending");
  try {
    const response = await fetch("/api/query", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body, redirect: "error", signal: AbortSignal.timeout(110000)
    });
    if (response.status === 400 || response.status === 413) {
      return { error: "Please check your name, email, ten-digit contact number and query, then submit again." };
    }
    if (response.status === 429) return { error: "Too many requests. Please wait before trying again." };
    if (response.ok) {
      const { ticketId } = await response.json();
      if (typeof ticketId === "string" && /^TCK-[a-f0-9-]{36}$/.test(ticketId)) return { ticket: ticketId };
    }
  } catch {
    // A timeout or unreadable receipt leaves the outcome unknown.
  }
  return { error: "We couldn't confirm submission. Your ticket may already exist. Check with support before resubmitting to avoid a duplicate." };
}
