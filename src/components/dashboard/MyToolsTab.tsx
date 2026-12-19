"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { TOOL_CATEGORIES } from "@/lib/types";
import type { ToolCategory } from "@/lib/types";

/** Edit form for one of the user's own tools. */
function EditToolForm({
  toolId,
  initialName,
  initialCategory,
  initialCondition,
  initialDescription,
  onDone,
}: {
  toolId: string;
  initialName: string;
  initialCategory: ToolCategory;
  initialCondition: string;
  initialDescription: string;
  onDone: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [category, setCategory] = useState<ToolCategory>(initialCategory);
  const [condition, setCondition] = useState(initialCondition);
  const [description, setDescription] = useState(initialDescription);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const updateTool = useMutation(api.tools.update);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await updateTool({
        toolId: toolId as never,
        name,
        category,
        condition,
        description,
        // Availability is toggled separately
        isAvailable: true,
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <input
        type="text"
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
      />
      <select
        value={category}
        onChange={(e) => setCategory(e.target.value as ToolCategory)}
        className="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
      >
        {TOOL_CATEGORIES.map((cat) => (
          <option key={cat} value={cat}>
            {cat}
          </option>
        ))}
      </select>
      <input
        type="text"
        required
        value={condition}
        onChange={(e) => setCondition(e.target.value)}
        className="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
      />
      <textarea
        required
        rows={2}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        className="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900"
      />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100"
        >
          Cancel
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  );
}

/** "My Listings": edit, remove and toggle availability of own tools. */
export default function MyToolsTab() {
  const tools = useQuery(api.tools.listMine);
  const updateTool = useMutation(api.tools.update);
  const removeTool = useMutation(api.tools.remove);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (tools === undefined) {
    return <p className="text-zinc-500">Loading listings…</p>;
  }

  if (tools.length === 0) {
    return (
      <p className="text-zinc-500">
        You haven&apos;t listed any tools yet. Use the &quot;List a
        Tool&quot; tab.
      </p>
    );
  }

  async function toggleAvailability(toolId: string, isAvailable: boolean) {
    setError(null);
    const tool = tools?.find((t) => t._id === toolId);
    if (!tool) return;
    try {
      await updateTool({
        toolId: toolId as never,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        isAvailable,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
    }
  }

  async function handleRemove(toolId: string, name: string) {
    setError(null);
    if (!window.confirm(`Delete tool "${name}"?`)) return;
    try {
      await removeTool({ toolId: toolId as never });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
    }
  }

  return (
    <section className="flex flex-col gap-4">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {tools.map((tool) => (
          <li
            key={tool._id}
            className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
          >
            {editingId === tool._id ? (
              <EditToolForm
                toolId={tool._id}
                initialName={tool.name}
                initialCategory={tool.category}
                initialCondition={tool.condition}
                initialDescription={tool.description}
                onDone={() => setEditingId(null)}
              />
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-semibold text-zinc-900">
                      {tool.name}
                    </h3>
                    <p className="text-sm text-zinc-500">
                      {tool.category} · Zustand: {tool.condition}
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
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setEditingId(tool._id)}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() =>
                      void toggleAvailability(tool._id, !tool.isAvailable)
                    }
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100"
                  >
                    {tool.isAvailable
                      ? "Mark as unavailable"
                      : "Mark as available"}
                  </button>
                  <button
                    onClick={() => void handleRemove(tool._id, tool.name)}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
                  >
                    Delete
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}