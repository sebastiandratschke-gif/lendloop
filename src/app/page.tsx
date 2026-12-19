import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { SignInButton, UserButton } from "@clerk/nextjs";
import PublicToolList from "@/components/PublicToolList";
import SyncUser from "@/components/SyncUser";

// Dynamic route: the page uses auth() (Clerk session),
// therefore no static prerendering (Next 16 convention).
export const instant = false;

export default async function Home() {
  const { userId } = await auth();

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center gap-12 px-6 py-16">
      <SyncUser />

      {/* Hero */}
      <section className="flex flex-col items-center gap-6 text-center">
        <h1 className="text-5xl font-semibold tracking-tight text-zinc-900 sm:text-6xl">
          LendLoop
        </h1>
        <p className="max-w-2xl text-lg text-zinc-600 sm:text-xl">
          Borrow what you need. Lend what you don&rsquo;t.
        </p>
        <div className="flex items-center gap-4">
          {userId ? (
            <>
              <Link
                href="/dashboard"
                className="rounded-full bg-zinc-900 px-6 py-3 font-medium text-white transition-colors hover:bg-zinc-700"
              >
                Go to dashboard
              </Link>
              <UserButton />
            </>
          ) : (
            <SignInButton mode="modal" forceRedirectUrl="/dashboard">
              <span className="rounded-full bg-zinc-900 px-6 py-3 font-medium text-white transition-colors hover:bg-zinc-700">
                Sign in to lend or borrow
              </span>
            </SignInButton>
          )}
        </div>
      </section>

      {/* Public tool list (name + category only) */}
      <section className="flex w-full flex-col items-center gap-6">
        <h2 className="text-2xl font-semibold text-zinc-900">
          Tools currently available
        </h2>
        <PublicToolList />
        <p className="max-w-xl text-center text-sm text-zinc-400">
          Note: This list is intentionally minimal. Descriptions, condition
          and lender details are visible after signing in.
        </p>
      </section>
    </main>
  );
}


