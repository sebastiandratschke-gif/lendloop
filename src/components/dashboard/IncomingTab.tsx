"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { formatDate, STATUS_BADGE_CLASSES, STATUS_LABELS } from "@/lib/format";

/**
 * "Incoming Requests": approve, reject or mark as returned requests for
 * the user's own tools.
 */
export default function IncomingTab() {
  const loans = useQuery(api.loans.listIncomingDetailed);
  const approveLoan = useMutation(api.loans.approve);
  const rejectLoan = useMutation(api.loans.reject);
  const markReturned = useMutation(api.loans.markReturned);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (loans === undefined) {
    return <p className="text-zinc-500">Loading requests…</p>;
  }

  if (loans.length === 0) {
    return (
      <p className="text-zinc-500">
        There are no incoming requests for your tools.
      </p>
    );
  }

  async function runAction(
    loanId: string,
    action: typeof approveLoan
  ) {
    setError(null);
    setBusyId(loanId);
    try {
      await action({ loanId: loanId as never });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {loans.map((loan) => (
          <li
            key={loan._id}
            className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h3 className="font-semibold text-zinc-900">
                  {loan.toolName}
                </h3>
                <p className="text-sm text-zinc-500">
                  Request from: {loan.borrowerName}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  STATUS_BADGE_CLASSES[loan.status]
                }`}
              >
                {STATUS_LABELS[loan.status]}
              </span>
            </div>

            <p className="text-sm text-zinc-600">
              Period: {formatDate(loan.startDate)} – {formatDate(loan.endDate)}
            </p>

            <div className="flex flex-wrap gap-2">
              {loan.status === "pending" && (
                <>
                  <button
                    disabled={busyId === loan._id}
                    onClick={() => void runAction(loan._id, approveLoan)}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    disabled={busyId === loan._id}
                    onClick={() => void runAction(loan._id, rejectLoan)}
                    className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </>
              )}
              {(loan.status === "approved" || loan.status === "overdue") && (
                <button
                  disabled={busyId === loan._id}
                  onClick={() => void runAction(loan._id, markReturned)}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-50"
                >
                  Mark as returned
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
