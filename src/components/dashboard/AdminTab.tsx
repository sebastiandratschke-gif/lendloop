"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { formatDate, STATUS_BADGE_CLASSES, STATUS_LABELS } from "@/lib/format";

/**
 * Admin tab (only visible & usable for role "admin"; Convex re-checks
 * every action server-side):
 * - remove arbitrary records (users, tools, loans)
 * - view all loans
 * - mark lenders as "Trusted Lender"
 */
export default function AdminTab() {
  const users = useQuery(api.users.listAll);
  const tools = useQuery(api.tools.listAll);
  const loans = useQuery(api.loans.listAll);
  const removeUser = useMutation(api.users.removeUser);
  const setTrustedLender = useMutation(api.users.setTrustedLender);
  const removeTool = useMutation(api.tools.remove);
  const removeLoan = useMutation(api.loans.removeLoan);
  const [error, setError] = useState<string | null>(null);

  if (users === undefined || tools === undefined || loans === undefined) {
    return <p className="text-zinc-500">Loading admin data…</p>;
  }

  const userName = (id: string) =>
    users.find((u) => u._id === id)?.name ?? "Unknown";
  const toolName = (id: string) =>
    tools.find((t) => t._id === id)?.name ?? "Unknown tool";

  async function guard(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
    }
  }

  return (
    <section className="flex flex-col gap-8">
      {error && <p className="text-sm text-red-600">{error}</p>}

      {/* User management */}
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-zinc-900">Users</h2>
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {users.map((user) => (
            <li
              key={user._id}
              className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col">
                  <span className="font-medium text-zinc-900">
                    {user.name}{" "}
                    <span className="text-xs font-normal text-zinc-400">
                      ({user.role})
                    </span>
                  </span>
                  <span className="text-sm text-zinc-500">{user.email}</span>
                </div>
                {user.isTrustedLender && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                    ✓ Trusted Lender
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    void guard(() =>
                      setTrustedLender({
                        userId: user._id,
                        isTrusted: !user.isTrustedLender,
                      })
                    )
                  }
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100"
                >
                  {user.isTrustedLender
                    ? "Remove trusted badge"
                    : "Mark as trusted lender"}
                </button>
                <button
                  onClick={() => {
                    if (
                      window.confirm(`Remove user "${user.name}"?`)
                    ) {
                      void guard(() => removeUser({ userId: user._id }));
                    }
                  }}
                  className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Tools */}
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-zinc-900">Tools</h2>
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {tools.map((tool) => (
            <li
              key={tool._id}
              className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-col">
                <span className="font-medium text-zinc-900">{tool.name}</span>
                <span className="text-sm text-zinc-500">
                  {tool.category} · Owner: {userName(tool.ownerId)}
                </span>
              </div>
              <button
                onClick={() => {
                  if (window.confirm(`Delete tool "${tool.name}"?`)) {
                    void guard(() => removeTool({ toolId: tool._id }));
                  }
                }}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Loans */}
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-zinc-900">
          All Loans
        </h2>
        <ul className="grid grid-cols-1 gap-3">
          {loans.map((loan) => (
            <li
              key={loan._id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-col">
                <span className="font-medium text-zinc-900">
                  {toolName(loan.toolId)}
                </span>
                <span className="text-sm text-zinc-500">
                  Lender: {userName(loan.ownerId)} · Borrower:{" "}
                  {userName(loan.borrowerId)} · {formatDate(loan.startDate)} –{" "}
                  {formatDate(loan.endDate)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    STATUS_BADGE_CLASSES[loan.status]
                  }`}
                >
                  {STATUS_LABELS[loan.status]}
                </span>
                <button
                  onClick={() => {
                    if (window.confirm("Remove this loan record?")) {
                      void guard(() => removeLoan({ loanId: loan._id }));
                    }
                  }}
                  className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
