"use client";

<<<<<<< HEAD
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiPatch, apiPost } from "@/lib/api";

type Notification = {
  id: number;
  event_type: string;
  message: string;
  target_url: string;
  actor_username: string | null;
  is_read: boolean;
  created_at: string;
};

type Props = { userId: number };

export function NotificationCenter({ userId }: Props) {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadNotifications() {
    try {
      const response = await fetch("/api/notifications/?page_size=50", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Could not load notifications.");
      const data = await response.json();
      if (!Array.isArray(data.results)) throw new Error("Invalid response.");
      setItems(data.results);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, [userId]);

  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${protocol}//${window.location.host}/ws/notifications/`);
    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "notification" && data.notification) {
          setItems((current) => [
            data.notification,
            ...current.filter((item) => item.id !== data.notification.id),
          ]);
        }
        if (data.type === "read_all") {
          setItems((current) => current.map((item) => ({ ...item, is_read: true })));
        }
        if (data.type === "read_state") {
          setItems((current) =>
            current.map((item) =>
              item.id === data.id ? { ...item, is_read: data.is_read } : item,
            ),
          );
        }
      } catch {
        // Ignore malformed server events.
      }
    };
    return () => socket.close();
  }, []);

  async function markRead(notification: Notification) {
    if (notification.is_read) return;
    const result = await apiPatch<Notification>(
      `/api/notifications/${notification.id}/`,
      { is_read: true },
    );
    if (result.ok && result.data) {
      setItems((current) =>
        current.map((item) => (item.id === notification.id ? result.data! : item)),
      );
    }
  }

  async function markAllRead() {
    const result = await apiPost("/api/notifications/read-all/");
    if (result.ok) {
      setItems((current) => current.map((item) => ({ ...item, is_read: true })));
    }
  }

  return (
    <section className="mx-auto w-full max-w-2xl rounded-3xl bg-white p-5 shadow-xl shadow-brand-900/10 ring-1 ring-brand-100 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-brand-900">Notifications</h1>
          <p className="mt-1 text-sm text-slate-500">Updates from your community.</p>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          Mark all read
        </button>
      </div>

      {loading ? (
        <p className="mt-8 text-sm text-slate-500">Loading notifications…</p>
      ) : error ? (
        <p role="alert" className="mt-8 text-sm text-rose-600">{error}</p>
      ) : items.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          You are all caught up.
        </p>
      ) : (
        <div className="mt-6 divide-y divide-slate-100">
          {items.map((notification) => (
            <button
              type="button"
              key={notification.id}
              onClick={() => markRead(notification)}
              className={`block w-full rounded-xl px-3 py-4 text-left transition hover:bg-brand-50 ${
                notification.is_read ? "" : "bg-brand-50/60"
              }`}
            >
              {notification.target_url ? (
                <Link href={notification.target_url} className="block">
                  <span className="font-semibold text-brand-900">{notification.message}</span>
                  <time className="mt-1 block text-xs text-slate-400" dateTime={notification.created_at}>
                    {new Date(notification.created_at).toLocaleString()}
                  </time>
                </Link>
              ) : (
                <>
                  <span className="font-semibold text-brand-900">{notification.message}</span>
                  <time className="mt-1 block text-xs text-slate-400" dateTime={notification.created_at}>
                    {new Date(notification.created_at).toLocaleString()}
                  </time>
                </>
              )}
            </button>
          ))}
        </div>
      )}
    </section>
=======
// TEMPORARY placeholder so the frontend builds.
// Replace this file with the real NotificationCenter when it is pushed.
export function NotificationCenter({ userId }: { userId: number }) {
  return (
    <p data-user-id={userId} className="mx-auto max-w-xl rounded-2xl bg-white p-8 text-center text-brand-900">
      Notifications are coming soon.
    </p>
>>>>>>> 066e60553bce2943305f4d65a664a3fc69f089e0
  );
}
