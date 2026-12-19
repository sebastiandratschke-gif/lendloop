"use client";

import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";

/**
 * Public, read-only tool list for the landing page.
 * Uses exclusively tools:listPublic - only name and category are shown
 * (no lender details whatsoever).
 */
export default function PublicToolList() {
  const tools = useQuery(api.tools.listPublic);

  if (tools === undefined) {
    return <p className="text-zinc-500">Loading tools…</p>;
  }

  if (tools.length === 0) {
    return (
      <p className="text-zinc-500">
        No tools available right now. Check back later!
      </p>
    );
  }

  return (
    <ul className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <li
          key={tool._id}
          className="flex flex-col gap-1 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
        >
          <span className="font-medium text-zinc-900">{tool.name}</span>
          <span className="text-sm text-zinc-500">{tool.category}</span>
        </li>
      ))}
    </ul>
  );
}
