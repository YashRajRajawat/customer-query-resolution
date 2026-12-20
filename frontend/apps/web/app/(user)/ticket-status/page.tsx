"use client";

import { useState } from "react";

export default function TicketStatus() {
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  async function lookup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setResult("");
    try {
      const response = await fetch("/api/query/status", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form))
      });
      if (response.status === 404) return setResult("No match. Check your email and ticket ID.");
      if (!response.ok) throw new Error();
      const data = await response.json();
      setResult(data.status.replace("_", " ") + (data.resolution ? "\n" + data.resolution : ""));
    } catch {
      setResult("Unable to check your ticket. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-100">
      <form onSubmit={lookup} className="max-w-md w-full bg-white p-8 rounded-xl shadow space-y-4">
        <h1 className="text-2xl font-bold">Ticket status</h1>
        <label className="block">Ticket ID<input className="w-full border p-2" required name="ticketId" /></label>
        <label className="block">Email<input className="w-full border p-2" required name="email" type="email" /></label>
        <button disabled={busy} className="bg-blue-600 text-white rounded px-4 py-2">Check status</button>
        <p role="status" className="whitespace-pre-wrap break-words">{result}</p>
      </form>
    </main>
  );
}
