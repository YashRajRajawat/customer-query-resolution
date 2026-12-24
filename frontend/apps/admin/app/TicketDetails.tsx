import type { Ticket } from "./api";

type Props = {
  ticketid: string;
  ticketDetails: Ticket | null;
  message: string;
  setMessage: (value: string) => void;
  error: string;
  busy: boolean;
  update: (action: "claim" | "resolve") => void;
  onBack: () => void;
};

export default function TicketDetails({
  ticketid, ticketDetails, message, setMessage, error, busy, update, onBack
}: Props) {
  return (
    <div className="p-3 sm:p-8">
      <div className="max-w-4xl mx-auto bg-white p-5 sm:p-8 rounded-2xl shadow-md border border-gray-200">

        {/* Header */}
        <div className="flex flex-wrap gap-3 justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800">
            <button onClick={() => onBack()} className="text-sm text-gray-500 hover:underline mr-6">
              ← Back
            </button>
            Ticket Details
          </h2>

          <span className="break-all text-sm bg-gray-900 text-white px-4 py-1 rounded-full">
            {ticketid}
          </span>
        </div>

        {/* Divider */}
        <div className="border-t mb-6"></div>

        {/* Query */}
        <div className="mb-6">
          <p className="text-sm text-gray-500 mb-1">Query</p>

          <div className="bg-gray-50 border rounded-lg p-4 text-gray-800 break-words leading-relaxed">
            {ticketDetails?.query || (error ? 'Unavailable' : 'Loading...')}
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
            ? <p className="whitespace-pre-wrap break-words">{ticketDetails.resolution || "Closed without a message"}</p>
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
