"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import { TOOL_CATEGORIES } from "@/lib/types";
import type { ToolCategory } from "@/lib/types";

/** "List a Tool" form. */
export default function NewToolTab() {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ToolCategory>("Power Tools");
  const [condition, setCondition] = useState("");
  const [description, setDescription] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const createTool = useMutation(api.tools.create);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);
    setBusy(true);
    try {
      await createTool({ name, category, condition, description });
      setName("");
      setCondition("");
      setDescription("");
      setMessage("Tool listed successfully!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="max-w-xl">
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-lg font-semibold text-zinc-900">
          List a new tool
        </h2>

        <label className="flex flex-col gap-1 text-sm text-zinc-600">
          Name
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Bosch 18V cordless drill"
            className="rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm text-zinc-600">
          Category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ToolCategory)}
            className="rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
          >
            {TOOL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm text-zinc-600">
          Condition
          <input
            type="text"
            required
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
            placeholder="e.g. Good, fully functional"
            className="rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm text-zinc-600">
          Short description
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What should borrowers know?"
            className="rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900"
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          className="self-start rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-50"
        >
          {busy ? "Saving…" : "List tool"}
        </button>

        {message && <p className="text-sm text-emerald-700">{message}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </section>
  );
}
