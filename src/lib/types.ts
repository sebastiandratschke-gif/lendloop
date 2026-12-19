/** UI types (mirror the Convex schema enums, see convex/schema.ts). */

export const TOOL_CATEGORIES = [
  "Power Tools",
  "Garden",
  "Kitchen",
  "Camping",
  "Other",
] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const LOAN_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "returned",
  "overdue",
] as const;

export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const CATEGORY_FILTERS = ["All", ...TOOL_CATEGORIES] as const;

export type CategoryFilter = (typeof CATEGORY_FILTERS)[number];

