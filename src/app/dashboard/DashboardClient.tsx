"use client";

import { useState } from "react";
import Link from "next/link";
import { SignOutButton, UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import SyncUser from "@/components/SyncUser";
import AllToolsTab from "@/components/dashboard/AllToolsTab";
import NewToolTab from "@/components/dashboard/NewToolTab";
import MyToolsTab from "@/components/dashboard/MyToolsTab";
import MyRequestsTab from "@/components/dashboard/MyRequestsTab";
import IncomingTab from "@/components/dashboard/IncomingTab";
import AdminTab from "@/components/dashboard/AdminTab";

type TabId =
  | "all"
  | "new"
  | "mine"
  | "requests"
  | "incoming"
  | "admin";

const BASE_TABS: { id: TabId; label: string }[] = [
  { id: "all", label: "All Tools" },
  { id: "new", label: "List a Tool" },
  { id: "mine", label: "My Listings" },
  { id: "requests", label: "My Requests" },
  { id: "incoming", label: "Incoming Requests" },
];

export default function DashboardClient() {
  const [activeTab, setActiveTab] = useState<TabId>("all");
  const currentUser = useQuery(api.users.getCurrent);
  const isAdmin = currentUser?.role === "admin";

  const tabs = isAdmin
    ? [...BASE_TABS, { id: "admin" as TabId, label: "Admin" }]
    : BASE_TABS;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-8">
      <SyncUser />

      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <Link href="/" className="text-2xl font-semibold tracking-tight">
            LendLoop
          </Link>
          <span className="hidden text-sm text-zinc-500 sm:inline">
            {currentUser ? `Hello, ${currentUser.name}!` : ""}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <UserButton />
          <SignOutButton>
            <button className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium transition-colors hover:bg-zinc-100">
              Sign out
            </button>
          </SignOutButton>
        </div>
      </header>

      {/* Tab navigation */}
      <nav className="flex flex-wrap gap-2 border-b border-zinc-200 pb-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? "bg-zinc-900 text-white"
                : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Tab content */}
      <div className="flex flex-col gap-6">
        {activeTab === "all" && <AllToolsTab />}
        {activeTab === "new" && <NewToolTab />}
        {activeTab === "mine" && <MyToolsTab />}
        {activeTab === "requests" && <MyRequestsTab />}
        {activeTab === "incoming" && <IncomingTab />}
        {activeTab === "admin" && isAdmin && <AdminTab />}
      </div>
    </div>
  );
}
