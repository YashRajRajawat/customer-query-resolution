'use client';

import { useEffect, useRef, useState } from "react";
import { submitQuery, type Phase } from "../submit";

const messages = {
  checking: "Connecting to support…",
  waking: "The service is starting. This can take a couple of minutes. Keep this page open. Your query has not been sent yet.",
  sending: "Submitting your query. Please wait for your ticket ID."
};

export default function Home() {
  const [ticket, setTicket] = useState("");
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<Phase | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    contact: "",
    query: ""
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (active.current) return;
    setTicket("");
    setError("");
    if (!formData.name.trim() || !formData.query.trim()) {
      setError("Enter a name and a query. Spaces alone are not enough.");
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    const slow = setTimeout(() => setPhase(current => current === "checking" ? "waking" : current), 3000);
    try {
      const result = await submitQuery(JSON.stringify(formData), setPhase, controller.signal);
      if ("ticket" in result) {
        setTicket(result.ticket);
        setFormData({ name: "", email: "", contact: "", query: "" });
      } else {
        setError(result.error);
      }
    } catch {
      setError("We couldn't confirm submission. Check with support before trying again.");
    } finally {
      clearTimeout(slow);
      active.current = null;
      setPhase(null);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="w-full max-w-md bg-white p-8 rounded-2xl shadow-lg">

        <h2 className="text-2xl font-bold text-center mb-6">
          Customer Query Form
        </h2>

        <div role="status" aria-live="polite">
          {phase && <p className="rounded-lg bg-blue-50 text-blue-900 p-3 mb-4">{messages[phase]}</p>}
          {ticket && <p className="rounded-lg bg-green-50 text-green-900 p-3 mb-4">Ticket created. Save this ID to check your ticket with your email.<br /><strong className="break-all select-all">{ticket}</strong></p>}
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 text-red-900 p-3 mb-4">{error}</p>}
        <form onSubmit={handleSubmit} aria-busy={!!phase}>
          <fieldset disabled={!!phase} className="space-y-5">

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Name
            </label>
            <input required
              name="name" maxLength={100}
              value={formData.name}
              onChange={handleChange}
              type="text"
              placeholder="Enter your name"
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input required
              name="email" maxLength={254}
              type="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="Enter your email"
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Contact Number
            </label>
            <input required
              name="contact"
              type="tel"
              value={formData.contact}
              onChange={handleChange}
              placeholder="Enter your contact number"
              pattern="[0-9]{10}"
              maxLength={10}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Query
            </label>
            <textarea required maxLength={4000}
              name="query"
              value={formData.query}
              onChange={handleChange}
              placeholder="Describe your issue..."
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            ></textarea>
          </div>

          <button
            type="submit"
            className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 disabled:opacity-70 disabled:cursor-wait transition duration-200"
          >
            {phase === "sending" ? "Submitting…" : phase ? "Connecting…" : "Submit"}
          </button>

          </fieldset>
        </form>
      </div>
    </div>
  );
}
