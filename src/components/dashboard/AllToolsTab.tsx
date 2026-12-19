"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { CATEGORY_FILTERS } from "@/lib/types";
import type { CategoryFilter } from "@/lib/types";
import { fromDateInputValue, toDateInputValue } from "@/lib/format";

/** Trusted badge for verified lenders. */
function TrustedBadge() {
  return (
    <span
      title="This lender has been marked as trusted by an admin."
      className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800"
    >
      ✓ Trusted Lender
    </span>
  );
}

/** Inline form to borrow a tool for a period of time. */
function BorrowForm({
  toolId,
  initialStart,
  initialEnd,
}: {
  toolId: string;
  initialStart: string;
  initialEnd: string;
}) {
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const requestLoan = useMutation(api.loans.requestLoan);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);
    if (!start || !end) {
      setError("Please select a period.");
      return;
    }
    setBusy(true);
    try {
      await requestLoan({
        toolId: toolId as never,
        startDate: fromDateInputValue(start),
        endDate: fromDateInputValue(end) + 24 * 60 * 60 * 1000 - 1,
      });
      setMessage("Request sent! The lender has been notified.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          From
          <input
            type="date"
            required
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          To
          <input
            type="date"
            required
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            className="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-50"
        >
          {busy ? "Sending…" : "Send request"}
        </button>
      </div>
      {message && <p className="text-sm text-emerald-700">{message}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  );
}

/** Overview of all tools with filter, badges and borrow form. */
export default function AllToolsTab() {
  const tools = useQuery(api.tools.listAllDetailed);
  const currentUser = useQuery(api.users.getCurrent);
  const [filter, setFilter] = useState<CategoryFilter>("All");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [borrowDefaults, setBorrowDefaults] = useState<{
    start: string;
    end: string;
  } | null>(null);

  if (tools === undefined || currentUser === undefined) {
    return <p className="text-zinc-500">Loading tools…</p>;
  }

  const filtered =
    filter === "All" ? tools : tools.filter((t) => t.category === filter);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {CATEGORY_FILTERS.map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              filter === cat
                ? "bg-zinc-900 text-white"
                : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="text-zinc-500">No tools in this category.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((tool) => {
            const isOwn = tool.ownerId === currentUser._id;
            return (
              <li
                key={tool._id}
                className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-semibold text-zinc-900">
                      {tool.name}
                    </h3>
                    <p className="text-sm text-zinc-500">
                      {tool.category} · Condition: {tool.condition}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      tool.isAvailable
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-zinc-200 text-zinc-600"
                    }`}
                  >
                    {tool.isAvailable ? "Available" : "On loan"}
                  </span>
                </div>

                <p className="text-sm text-zinc-600">{tool.description}</p>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-zinc-500">
                    Lender: {tool.ownerName}
                  </span>
                  {tool.ownerIsTrustedLender && <TrustedBadge />}
                </div>

                {isOwn ? (
                  <p className="text-sm text-zinc-400">
                    This is your own tool.
                  </p>
                ) : tool.isAvailable ? (
                  <>
                    <button
                      onClick={() => {
                        // Compute the timestamps in the event handler
                        // (today through tomorrow) - never during render.
                        setBorrowDefaults({
                          start: toDateInputValue(Date.now()),
                          end: toDateInputValue(Date.now() + 24 * 60 * 60 * 1000),
                        });
                        setExpandedId(
                          expandedId === tool._id ? null : tool._id
                        );
                      }}
                      className="self-start rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium transition-colors hover:bg-zinc-100"
                    >
                      {expandedId === tool._id
                        ? "Cancel"
                        : "Borrow for a period"}
                    </button>
                    {expandedId === tool._id && borrowDefaults && (
                      <BorrowForm
                        toolId={tool._id}
                        initialStart={borrowDefaults.start}
                        initialEnd={borrowDefaults.end}
                      />
                    )}
                  </>
                ) : (
                  <p className="text-sm text-zinc-400">
                    Currently unavailable.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}