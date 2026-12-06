"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiPost, notifyAuthChanged } from "@/lib/api";
import { avatarSrc, fetchMyProfile } from "@/lib/profile";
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
  const pathname = usePathname();
  const [avatar, setAvatar] = useState<string | null>(null);

  // Reload the avatar after navigation so a new photo shows up right after saving.
  useEffect(() => {
    if (!user) {
      setAvatar(null);
      return;
    }
    fetchMyProfile()
      .then((profile) => setAvatar(avatarSrc(profile.avatar)))
      .catch(() => setAvatar(null));
  }, [user?.id, pathname]);

  return (
    <header className="flex items-center justify-between gap-4 py-5">
      <Logo />
      <nav className="flex min-h-10 items-center gap-2" aria-label="Account">
        {loading ? null : user ? (
          <>
            <Link
              href="/"
              className="rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-white"
            >
              Home
            </Link>
            <Link
              href="/chat"
              className="rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-white"
            >
              Messages
            </Link>
            <Link
              href="/notification"
              className="rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-white"
            >
              Notifications
            </Link>
            <Link
              href="/friends"
              className="rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-white"
            >
              Friends
            </Link>
            <Link
              href="/profile/me"
              aria-label={`Profile: ${user.username}`}
              title={user.username}
              className="rounded-full transition hover:opacity-80"
            >
              <Avatar name={user.username} src={avatar} className="h-9 w-9 text-sm ring-2" />
            </Link>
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
