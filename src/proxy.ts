import { clerkMiddleware } from "@clerk/nextjs/server";

/**
 * Clerk-Proxy (Next.js 16 "proxy"-Konvention, frueher middleware.ts):
 * schleust alle Requests durch Clerk. Das eigentliche RBAC liegt in
 * Convex (serverseitige Pruefung in jeder Funktion).
 */
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};