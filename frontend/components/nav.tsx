"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiPost, notifyAuthChanged } from "@/lib/api";
import { PROFILE_CHANGED_EVENT, avatarSrc, fetchMyProfile } from "@/lib/profile";
import GlobalSearch from "./global-search";
import MessengerPanel from "./messenger-panel";
import { Logo } from "./logo";
import { Avatar } from "./ui";
import { useCurrentUser } from "./use-current-user";
import { useI18n } from "@/lib/i18n";

function LanguageSelector() {
  const { locale, setLocale, t } = useI18n();

  return (
    <label className="inline-flex items-center gap-2">
      <span className="sr-only">{t("common.language")}</span>
      <select
        aria-label={t("common.language")}
        value={locale}
        onChange={(event) => {
          const value = event.currentTarget.value;
          if (value === "fr" || value === "en" || value === "ar") {
            setLocale(value);
          }
        }}
        className="max-w-28 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-brand-900 sm:max-w-none sm:px-3 sm:text-sm"
      >
        <option value="fr">{t("common.french")}</option>
        <option value="en">{t("common.english")}</option>
        <option value="ar">{t("common.arabic")}</option>
      </select>
    </label>
  );
}

export function LogoutButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const { t } = useI18n();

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
      {busy ? t("navigation.loggingOut") : t("navigation.logout")}
    </button>
  );
}

export default function Nav() {
  const { user, loading } = useCurrentUser();
  const { t } = useI18n();
  const pathname = usePathname();
  const [avatar, setAvatar] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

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
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${protocol}//${window.location.host}/ws/profile-updates/`);
      ws.onopen = () => {
        heartbeatTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "heartbeat" }));
          }
        }, 25000);
      };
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
          } else if (data.type === "post.reaction") {
            window.dispatchEvent(
              new CustomEvent("post-reaction-changed", { detail: data }),
            );
          }
        } catch {
          // ignore malformed messages
        }
      };
      ws.onclose = () => {
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        if (!closed) {
          reconnectTimer = setTimeout(connect, 3000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      ws?.close();
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user) {
      setUnreadNotifications(0);
      return;
    }

    let closed = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const loadUnreadCount = () => {
      fetch("/api/notifications/unread-count/", {
        credentials: "same-origin",
        cache: "no-store",
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (!closed && typeof data?.count === "number") {
            setUnreadNotifications(data.count);
          }
        })
        .catch(() => {});
    };

    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${protocol}//${window.location.host}/ws/notifications/`);
      socket.onmessage = ({ data }) => {
        try {
          const event = JSON.parse(data);
          if (event.type === "notification" && event.notification) {
            window.dispatchEvent(
              new CustomEvent("notification-received", { detail: event.notification }),
            );
            loadUnreadCount();
          } else if (event.type === "read_all" || event.type === "read_state") {
            loadUnreadCount();
          }
        } catch {
          // Ignore malformed server events.
        }
      };
      socket.onclose = () => {
        if (!closed) reconnectTimer = setTimeout(connect, 3000);
      };
    };

    loadUnreadCount();
    connect();
    window.addEventListener("notifications-read", loadUnreadCount);
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      window.removeEventListener("notifications-read", loadUnreadCount);
      socket?.close();
    };
  }, [user?.id]);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex w-full flex-wrap items-center gap-3 px-3 py-2.5 sm:px-6 lg:px-8">
        <Logo />
        {loading ? null : user ? (
          <>
            <GlobalSearch />
            <nav className="ms-auto flex items-center gap-1 sm:gap-2" aria-label={t("navigation.main")}>
              <Link
                href="/"
                aria-current={pathname === "/" ? "page" : undefined}
                className={`inline-flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold transition hover:bg-brand-50 sm:px-3 ${
                  pathname === "/" ? "bg-brand-50 text-brand-700" : "text-slate-600"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" strokeLinejoin="round" />
                </svg>
                <span className="hidden lg:inline">{t("navigation.home")}</span>
              </Link>
              <Link
                href="/friends"
                aria-current={pathname === "/friends" ? "page" : undefined}
                className={`inline-flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold transition hover:bg-brand-50 sm:px-3 ${
                  pathname.startsWith("/friends") ? "bg-brand-50 text-brand-700" : "text-slate-600"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <circle cx="9" cy="8" r="3.5" />
                  <path d="M2.5 20c1.2-3.1 3.5-4.7 6.5-4.7s5.3 1.6 6.5 4.7M16 5.2a3.3 3.3 0 0 1 0 6.3m1.3 3c2 .5 3.4 1.8 4.2 4" strokeLinecap="round" />
                </svg>
                <span className="hidden lg:inline">{t("navigation.friends")}</span>
              </Link>
              <MessengerPanel />
              <Link
                href="/notification"
                aria-current={pathname.startsWith("/notification") ? "page" : undefined}
                className={`inline-flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold transition hover:bg-brand-50 sm:px-3 ${
                  pathname.startsWith("/notification") ? "bg-brand-50 text-brand-700" : "text-slate-600"
                }`}
              >
                <span className="relative">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {unreadNotifications > 0 && (
                    <span
                      aria-label={`${unreadNotifications} unread notifications`}
                      className="absolute -right-2 -top-2 min-w-4 rounded-full bg-rose-600 px-1 text-center text-[10px] leading-4 text-white"
                    >
                      {unreadNotifications > 99 ? "99+" : unreadNotifications}
                    </span>
                  )}
                </span>
                <span className="hidden lg:inline">{t("navigation.notifications")}</span>
              </Link>
              <LanguageSelector />
              <details className="relative ms-1">
                <summary
                  aria-label={t("navigation.accountMenu", { username: user.username })}
                  title={isOnline ? t("common.online") : t("common.offline")}
                  className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-full transition hover:bg-brand-50 [&::-webkit-details-marker]:hidden"
                >
                  <Avatar name={user.username} src={avatar} className="h-9 w-9 text-sm ring-2 ring-white" />
                </summary>
                <div className="absolute end-0 top-12 z-50 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                  <Link
                    href="/profile/me"
                    className="block rounded-xl px-3 py-2 text-sm font-semibold text-brand-900 transition hover:bg-brand-50"
                  >
                    {t("navigation.profileFor", { username: user.username })}
                  </Link>
                  <LogoutButton className="mt-1 w-full justify-center" />
                </div>
              </details>
            </nav>
          </>
        ) : (
          <nav className="ms-auto flex items-center gap-2" aria-label={t("navigation.account")}>
            <LanguageSelector />
            <Link
              href="/login"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-brand-900 transition hover:bg-brand-50"
            >
              {t("navigation.login")}
            </Link>
            <Link
              href="/register"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-brand-600/25 transition hover:bg-brand-700"
            >
              {t("navigation.signup")}
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
