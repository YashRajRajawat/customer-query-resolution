'use client';

import { use, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { adminRequest, type Ticket } from "../../../api";

export default function TicketPage({ params }: { params: Promise<{ ticketid: string }> }) {
  const router = useRouter();
  const { ticketid } = use(params);
  const path = "tickets/" + encodeURIComponent(ticketid);
  const [ticketDetails, setTicketDetails] = useState<Ticket | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    adminRequest(path).then(r => r.json()).then(setTicketDetails)
      .catch(e => setError(e.message));
  }, [path]);

  async function update(action: "claim" | "resolve") {
    setBusy(true);
    setError("");
    try {
      await adminRequest(path + "/" + action, { message });
      setTicketDetails(await (await adminRequest(path)).json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-4xl mx-auto bg-white p-8 rounded-2xl shadow-md border border-gray-200">

        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800">
            <button onClick={() => router.back()} className="text-sm text-gray-500 hover:underline mr-6">
              ← Back
            </button>
            Ticket Details
          </h2>

          <span className="text-sm bg-gray-900 text-white px-4 py-1 rounded-full">
            {ticketid}
          </span>
        </div>

        {/* Divider */}
        <div className="border-t mb-6"></div>

        {/* Query */}
        <div className="mb-6">
          <p className="text-sm text-gray-500 mb-1">Query</p>

          <div className="bg-gray-50 border rounded-lg p-4 text-gray-800 leading-relaxed">
            {ticketDetails?.query || 'Loading...'}
          </div>
        </div>

        {/* Status + Email Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

          {/* Status */}
          <div>
            <p className="text-sm text-gray-500 mb-1">Status</p>

            <span
              className={`inline-block px-3 py-1 text-sm font-medium rounded-full
                ${
                  ticketDetails?.status === 'OPEN'
                    ? 'bg-green-100 text-green-700'
                    : ticketDetails?.status === 'IN_PROGRESS'
                    ? 'bg-yellow-100 text-yellow-700'
                    : ticketDetails?.status === 'CLOSED'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-gray-100 text-gray-700'
                }
              `}
            >
              {ticketDetails?.status
                ? ticketDetails.status
                    .toLowerCase()
                    .replace('_', ' ')
                    .replace(/\b\w/g, (c: string) => c.toUpperCase())
                : 'Loading...'}
            </span>
          </div>

          {/* Customer Email */}
          <div>
            <p className="text-sm text-gray-500 mb-1">Customer Email</p>

            <div className="bg-gray-50 border rounded-lg p-3 text-gray-800">
              {ticketDetails?.customer?.email || 'Loading...'}
            </div>
          </div>

        </div>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        {ticketDetails && <div className="mt-6 space-y-4">
          <p>Assigned admin · {ticketDetails.assignedAdminId ?? "Unassigned"}</p>
          {ticketDetails.status === "OPEN" && <button disabled={busy} onClick={() => update("claim")}
            className="border rounded p-2">Assign to me</button>}
          {ticketDetails.status === "CLOSED"
            ? <p className="whitespace-pre-wrap">{ticketDetails.resolution || "Closed without a message"}</p>
            : <>
              <label className="block">Customer resolution
                <textarea className="block border p-2 w-full" maxLength={4000} value={message}
                  onChange={event => setMessage(event.target.value)} />
              </label>
              <button disabled={busy || !message.trim()} onClick={() => update("resolve")}
                className="bg-black text-white rounded p-3 disabled:opacity-50">Resolve ticket</button>
            </>}
        </div>}
      </div>
    </div>
  );
}
