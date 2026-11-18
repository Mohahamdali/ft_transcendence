"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiPost, notifyAuthChanged } from "@/lib/api";
import { Logo } from "./logo";
import { Avatar } from "./ui";
import { useCurrentUser } from "./use-current-user";

export function LogoutButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      await apiPost("/api/users/logout/");
    } catch {
    } finally {
      notifyAuthChanged();
      setBusy(false);
      router.push("/login");
    }
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      className={`rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-brand-900 transition hover:border-brand-200 hover:bg-brand-50 disabled:opacity-60 ${className}`}
    >
      {busy ? "Logging out..." : "Log out"}
    </button>
  );
}

export default function Nav() {
  const { user, loading } = useCurrentUser();

  return (
    <header className="flex items-center justify-between gap-4 py-5">
      <Logo />
      <nav className="flex min-h-10 items-center gap-2" aria-label="Account">
        {loading ? null : user ? (
          <>
            <span className="hidden items-center gap-2 pr-2 text-sm font-medium text-brand-900 sm:flex">
              <Avatar name={user.username} className="h-8 w-8 text-sm ring-2" />
              {user.username}
            </span>
            <LogoutButton />
          </>
        ) : (
          <>
            <Link
              href="/login"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-brand-900 transition hover:bg-white"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-brand-600/25 transition hover:bg-brand-700"
            >
              Sign up
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}
