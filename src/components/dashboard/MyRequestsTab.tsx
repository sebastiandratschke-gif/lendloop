"use client";

import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { formatDate, formatRelative, STATUS_BADGE_CLASSES, STATUS_LABELS } from "@/lib/format";

/**
 * "My Requests": own loan requests incl. status and the latest
 * automation activity per loan (e.g. "Reminder sent 2 days ago"),
 * read from automationLogs.
 */
export default function MyRequestsTab() {
  const loans = useQuery(api.loans.listOutgoingDetailed);
  const loanIds = loans?.map((l) => l._id) ?? [];
  const logs = useQuery(
    api.automationLogs.listForLoans,
    loanIds.length > 0 ? { loanIds } : "skip"
  );

  if (loans === undefined) {
    return <p className="text-zinc-500">Loading requests…</p>;
  }

  if (loans.length === 0) {
    return (
      <p className="text-zinc-500">
        You haven&apos;t requested any loans yet.
      </p>
    );
  }

  // Determine the latest automation activity per loan
  type AutomationLog = NonNullable<typeof logs>[number];
  const latestLogByLoan = new Map<string, AutomationLog>();
  for (const log of logs ?? []) {
    if (!latestLogByLoan.has(log.loanId)) {
      latestLogByLoan.set(log.loanId, log);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {loans.map((loan) => {
          const latestLog = latestLogByLoan.get(loan._id);
          return (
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
                    Lender: {loan.ownerName}
                    {loan.ownerIsTrustedLender ? " · Trusted Lender" : ""}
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

              {latestLog ? (
                <p className="rounded-lg bg-zinc-50 px-3 py-2 text-sm text-zinc-600">
                  🤖 Latest automation: {latestLog.message} (
                  {formatRelative(latestLog.createdAt)})
                </p>
              ) : (
                <p className="rounded-lg bg-zinc-50 px-3 py-2 text-sm text-zinc-400">
                  🤖 No automation activity yet.
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
