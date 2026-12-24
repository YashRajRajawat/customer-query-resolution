import type { Ticket } from "./api";

type Props = {
  tickets: Pick<Ticket, "ticketId" | "query" | "status">[];
  handleView: (id: string) => void;
};

export default function TicketTable({ tickets, handleView }: Props) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200">
      <div className="max-h-[65vh] overflow-auto">
        <table className="w-full text-sm max-sm:block">
          <thead className="max-sm:sr-only bg-gray-50 text-gray-600 uppercase text-xs">
            <tr>
              <th className="px-4 py-3 text-left">Ticket ID</th>
              <th className="px-4 py-3 text-left">Query</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y max-sm:block">

            {tickets.map((ticket) => (
              <tr key={ticket.ticketId} className="hover:bg-gray-50 transition max-sm:grid max-sm:grid-cols-2 max-sm:items-center">
                <td className="max-sm:col-span-2 px-4 py-3 font-medium break-all text-gray-800">
                  {ticket.ticketId}
                </td>
                <td className="max-sm:col-span-2 px-4 py-3">
                  <textarea
                    aria-label="Query" value={ticket.query}
                    readOnly
                    rows={2}
                    className="w-full resize-none border border-gray-200 rounded-lg p-2 bg-gray-50 text-sm focus:outline-none"
                  />
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`whitespace-nowrap px-3 py-1 text-xs font-semibold rounded-full
                      ${
                        ticket.status === 'OPEN'
                          ? 'bg-green-100 text-green-700'
                          : ticket.status === 'IN_PROGRESS'
                          ? 'bg-yellow-100 text-yellow-700'
                          : ticket.status === 'CLOSED'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-gray-100 text-gray-700'
                      }
                    `}
                  >
                    {ticket.status
                      ?.toLowerCase()
                      .replace('_', ' ')
                      .replace(/\b\w/g, (c: string) => c.toUpperCase())}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <button
                    onClick={() => handleView(ticket.ticketId)}
                    className="px-4 py-2 text-sm bg-black text-white rounded-lg hover:bg-gray-700 transition"
                  >
                    View
                  </button>
                </td>

              </tr>
            ))}

          </tbody>
        </table>
      </div>
    </div>
  );
}
