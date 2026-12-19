import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import DashboardClient from "./DashboardClient";

// Dynamic route: auth() guard + conditional redirect,
// therefore no static prerendering (Next 16 convention).
export const instant = false;

/**
 * Dashboard: signed-in users only (server-side guard).
 * Signed-out visitors are redirected to the landing page.
 */
export default async function DashboardPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect("/");
  }
  return <DashboardClient />;
}
