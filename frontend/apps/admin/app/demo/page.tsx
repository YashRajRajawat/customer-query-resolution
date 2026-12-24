"use client";

import { useState } from "react";
import Link from "next/link";
import TicketTable from "../TicketTable";
import TicketDetails from "../TicketDetails";
import type { Ticket } from "../api";
import { createSample, updateSample } from "./workflow";

const example = "My order #1042 arrived without the charging cable. Can you send a replacement?";
const reply = "We shipped a replacement cable at no charge. It should arrive within three working days.";
const primary = "rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800 disabled:opacity-50";
const link = "text-blue-700 font-semibold hover:underline";

export default function Demo() {
  const [query, setQuery] = useState(example);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [view, setView] = useState<"queue" | "details" | "customer">("queue");
  const [message, setMessage] = useState("");
  const step = !ticket ? 0 : view === "customer" ? 2 : 1;

  function reset() {
    setQuery(example);
    setTicket(null);
    setView("queue");
    setMessage("");
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-950 text-white">
        <div className="max-w-4xl mx-auto px-5 py-6">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold text-sky-300">Interactive demo</span>
            <nav className="flex gap-4">
              <button className="hover:underline" onClick={reset}>Reset demo</button>
              <Link className="hover:underline" href="/login">Admin login</Link>
            </nav>
          </div>
          <h1 className="mt-5 text-3xl font-bold tracking-tight">Customer Query Resolution</h1>
          <p className="mt-2 text-sm text-slate-300">
            Try both roles with sample data. Changes stay in this tab until you refresh. No live tickets or email.
          </p>
        </div>
      </header>
      <div className="max-w-4xl mx-auto px-5 py-6">
        <ol className="grid grid-cols-3 gap-2 text-sm font-semibold mb-6">
          {["Create ticket", "Admin desk", "Customer view"].map((label, index) =>
            <li key={label} aria-current={step === index ? "step" : undefined}
              className={"border-t-4 pt-2 " + (step === index ? "border-blue-700 text-blue-800" : "border-slate-200 text-slate-600")}>
              {index + 1}. {label}
            </li>)}
        </ol>
        {!ticket ? (
          <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-xl font-bold">Submit a sample request</h2>
            <p className="mt-2 text-sm text-slate-600">Use the example or write a fictional issue. Leave out personal details.</p>
            <label className="block mt-6 text-sm font-semibold">Customer query
              <textarea className="mt-2 w-full border border-slate-300 rounded-lg p-4 text-base font-normal"
                rows={4} maxLength={4000} value={query} onChange={event => setQuery(event.target.value)} />
            </label>
            <button className={primary + " mt-4"} disabled={!query.trim()} onClick={() => setTicket(createSample(query))}>
              Create ticket and open admin desk →
            </button>
          </section>
        ) : view === "customer" ? (
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
            <h2 className="text-xl font-bold">Ticket status · {ticket.ticketId}</h2>
            <p role="status" className="font-bold text-blue-800">{ticket.status.replace("_", " ")}</p>
            {ticket.resolution && <p className="whitespace-pre-wrap break-words">{ticket.resolution}</p>}
            <div className="flex flex-wrap items-center gap-5">
              <button className={link} onClick={() => setView("details")}>Back to admin desk</button>
              {ticket.status === "CLOSED" && <button className={primary} onClick={reset}>Try another ticket</button>}
            </div>
          </section>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-sm">
              <p role="status">{view === "queue" ? "Select View to inspect the ticket." :
                ticket.status === "OPEN" ? "Select Assign to me to start working." :
                ticket.status === "IN_PROGRESS" ? "Write a reply and select Resolve ticket." :
                "Ticket closed. Check the customer view."}</p>
              <button className={link} onClick={() => setView("customer")}>View as customer →</button>
            </div>
            {view === "queue" ? (
              <section className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <h2 className="text-xl font-bold mb-4">Query Tickets</h2>
                <TicketTable tickets={[ticket]} handleView={() => setView("details")} />
              </section>
            ) : (
              <>
                {ticket.status !== "CLOSED" && !message && query === example &&
                  <button className={link + " text-sm"} onClick={() => setMessage(reply)}>Use sample reply</button>}
                <TicketDetails ticketid={ticket.ticketId} ticketDetails={ticket} message={message}
                  setMessage={setMessage} busy={false} error="" onBack={() => setView("queue")}
                  update={action => setTicket(updateSample(ticket, action, message))} />
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
