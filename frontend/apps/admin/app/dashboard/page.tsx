'use client';

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import TicketTable from "../TicketTable";
import { adminRequest, type Ticket } from "../api";

export default function Dashboard() {
  const router = useRouter();

  const [tickets, setTickets] = useState<Pick<Ticket, "ticketId" | "query" | "status">[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    adminRequest("tickets?page=" + page).then(async response => {
      const rows = await response.json();
      if (!current) return;
      setTickets(rows);
      setTotal(Number(response.headers.get("x-total-count") ?? rows.length));
    }).catch(error => {
      if (current) setError(error.message);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [page]);

  function changePage(next: number) {
    setLoading(true);
    setError("");
    setTickets([]);
    setPage(next);
  }

  const handleView = (ticketId: string) => {
    router.push(`/dashboard/tickets/${ticketId}`);
  }

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-6xl mx-auto bg-white p-8 rounded-2xl shadow-md border border-gray-200">

        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800">
            Query Tickets
          </h2>

          <span className="text-sm text-gray-500">
            Total: {total}
          </span>
        </div>

        {error && <p role="alert">{error}</p>}
        {loading && <p role="status">Loading tickets…</p>}
        <TicketTable tickets={tickets} handleView={handleView} />
        <nav aria-label="Ticket pages" className="mt-4 flex justify-between text-sm">
          <button disabled={loading || page === 0} className="disabled:opacity-40" onClick={() => changePage(page - 1)}>Previous</button>
          <span>Page {page + 1} of {Math.max(1, Math.ceil(total / 25))}</span>
          <button disabled={loading || (page + 1) * 25 >= total} className="disabled:opacity-40" onClick={() => changePage(page + 1)}>Next</button>
        </nav>

      </div>
    </div>
  );
}
