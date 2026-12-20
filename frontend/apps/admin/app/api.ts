export type Ticket = {
  id: number;
  ticketId: string;
  query: string;
  status: "OPEN" | "IN_PROGRESS" | "CLOSED";
  assignedAdminId: number | null;
  resolution: string | null;
  customer: { email: string };
};

export async function adminRequest(path: string, body?: object) {
  const response = await fetch("/api/admin/" + path, body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  } : { cache: "no-store" });
  if (response.status === 401) window.location.replace("/login");
  if (!response.ok) throw new Error(response.status === 409
    ? "Ticket already claimed or closed. Refresh to see its status."
    : "Could not complete the request. Please try again.");
  return response;
}
