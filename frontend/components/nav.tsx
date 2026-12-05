"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiPost, notifyAuthChanged } from "@/lib/api";
import { PROFILE_CHANGED_EVENT, avatarSrc, fetchMyProfile } from "@/lib/profile";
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
  const [isOnline, setIsOnline] = useState<boolean>(true);

  // Reload the avatar after navigation or profile updates so changes show up immediately.
  useEffect(() => {
    if (!user) {
      setAvatar(null);
      return;
    }
    const loadAvatar = () => {
      fetchMyProfile()
        .then((profile) => {
          setAvatar(avatarSrc(profile.avatar));
          if (typeof profile.is_online === "boolean") {
            setIsOnline(profile.is_online);
          }
        })
        .catch(() => setAvatar(null));
    };
    loadAvatar();
    window.addEventListener(PROFILE_CHANGED_EVENT, loadAvatar);
    const onUserStatusChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; isOnline?: boolean }>).detail;
      if (detail?.userId && detail.userId === String(user.id)) {
        setIsOnline(Boolean(detail.isOnline));
      }
    };
    window.addEventListener("user-status-changed", onUserStatusChanged);
    return () => {
      window.removeEventListener(PROFILE_CHANGED_EVENT, loadAvatar);
      window.removeEventListener("user-status-changed", onUserStatusChanged);
    };
  }, [user?.id, pathname]);

  // Single shared WebSocket listener for real-time profile avatar updates.
  useEffect(() => {
    if (!user) return;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${protocol}//${window.location.host}/ws/profile-updates/`);
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === "profile_updated" && data.user_id) {
            window.dispatchEvent(
              new CustomEvent(PROFILE_CHANGED_EVENT, {
                detail: {
                  userId: String(data.user_id),
                  avatar: data.avatar ?? null,
                },
              }),
            );
          } else if (
            data.type === "friends.changed" &&
            Array.isArray(data.user_ids) &&
            data.user_ids.map(String).includes(String(user.id))
          ) {
            window.dispatchEvent(new CustomEvent("friends-changed"));
          } else if (data.type === "user.status" && data.user_id) {
            window.dispatchEvent(
              new CustomEvent("user-status-changed", {
                detail: {
                  userId: String(data.user_id),
                  isOnline: Boolean(data.is_online),
                },
              }),
            );
          }
        } catch {
          // ignore malformed messages
        }
      };
      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = setTimeout(connect, 3000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [user?.id]);

  return (
    <header className="flex items-center justify-between gap-4 py-5">
      <Logo />
      <nav className="flex min-h-10 items-center gap-2" aria-label="Account">
        {loading ? null : user ? (
          <>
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
