'use client';

import TicketDetails from "../../../TicketDetails";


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
    <div className="min-h-screen bg-gray-100">
      <TicketDetails ticketid={ticketid} ticketDetails={ticketDetails} message={message}
        setMessage={setMessage} error={error} busy={busy} update={update} onBack={() => router.back()} />
    </div>
  );
}
