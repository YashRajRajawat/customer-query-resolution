import type { Ticket } from "../api";

export function createSample(query: string): Ticket | null {
  const text = query.trim();
  if (!text || text.length > 4000) return null;
  return {
    id: 1, ticketId: "DEMO-1001", query: text, status: "OPEN",
    customer: { email: "alex@example.invalid" }, assignedAdminId: null, resolution: null
  };
}

export function updateSample(ticket: Ticket, action: "claim" | "resolve", message: string): Ticket {
  if (ticket.status === "CLOSED") return ticket;
  if (action === "claim") return { ...ticket, status: "IN_PROGRESS", assignedAdminId: 1 };
  const text = message.trim();
  if (!text || text.length > 4000) return ticket;
  return { ...ticket, status: "CLOSED", assignedAdminId: 1, resolution: text };
}
