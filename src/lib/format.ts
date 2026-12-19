import type { LoanStatus } from "./types";

/** Formats a Unix timestamp (ms) as an English date. */
export function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** Relative time, e.g. "2 days ago" or "just now". */
export function formatRelative(ms: number): string {
  const diff = Date.now() - ms;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }
  const days = Math.floor(hours / 24);
  if (days < 30) {
    return `${days} day${days === 1 ? "" : "s"} ago`;
  }
  const months = Math.floor(days / 30);
  return `${months} month${months === 1 ? "" : "s"} ago`;
}

export const STATUS_LABELS: Record<LoanStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  returned: "Returned",
  overdue: "Overdue",
};

export const STATUS_BADGE_CLASSES: Record<LoanStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
  returned: "bg-zinc-100 text-zinc-700",
  overdue: "bg-orange-100 text-orange-800",
};

/** Converts an ms timestamp into an <input type="date"> format. */
export function toDateInputValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Converts an <input type="date"> value into an ms timestamp (00:00). */
export function fromDateInputValue(value: string): number {
  return new Date(`${value}T00:00:00`).getTime();
}

