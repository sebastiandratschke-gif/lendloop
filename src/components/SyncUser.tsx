"use client";

import { useEffect } from "react";
import { useAuth } from "@clerk/nextjs";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";

/**
 * Syncs the user profile (name/email from Clerk) with the Convex users
 * table after login. Renders nothing visible.
 */
export default function SyncUser() {
  const { isSignedIn, isLoaded } = useAuth();
  const syncUser = useMutation(api.users.syncUser);

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      void syncUser().catch((e: unknown) => {
        console.error("SyncUser failed:", e);
      });
    }
  }, [isLoaded, isSignedIn, syncUser]);

  return null;
}
