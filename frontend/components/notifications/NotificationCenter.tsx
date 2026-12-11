"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Notification = {
  id: number | string;
  recipient_id: number | string;
  actor_id: number | string | null;
  event_type: string;
  message: string;
  target_url: string;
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
      const response = await fetch("/api/notifications", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Could not load notifications.");
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid response.");
      setItems(data as Notification[]);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
      loadNotifications();

    const interval = setInterval(() => {
      loadNotifications();
    }, 5000);
    return () => clearInterval(interval);
  }, [userId]);

  async function markRead(notification: Notification) {
    if (notification.is_read) return;
    try {
      const response = await fetch(`/api/notifications/${notification.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Could not mark notification as read.");
      const updated = (await response.json()) as Notification;
      setItems((current) =>
        current.map((item) => (item.id === notification.id ? updated : item)),
      );
    } catch (markError) {
      setError(markError instanceof Error ? markError.message : "Could not mark notification as read.");
    }
  }

  async function markAllRead() {
    try {
      const response = await fetch("/api/notifications/read-all", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Could not mark notifications as read.");
      setItems((current) => current.map((item) => ({ ...item, is_read: true })));
      setError(null);
    } catch (markError) {
      setError(markError instanceof Error ? markError.message : "Could not mark notifications as read.");
    }
  }

  async function deleteNotification(notification: Notification) {
    try {
      const response = await fetch(`/api/notifications/${notification.id}`, {
        method: "DELETE",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Could not delete notification.");

      const result = (await response.json()) as { deleted: number };
      if (result.deleted !== 1) throw new Error("Notification not found.");

      setItems((current) => current.filter((item) => item.id !== notification.id));
      setError(null);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete notification.");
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
            <div
              key={notification.id}
              className={`flex items-center gap-3 rounded-xl px-3 py-4 transition hover:bg-brand-50 ${
                notification.is_read ? "" : "bg-brand-50/60"
              }`}
            >
              <div className="min-w-0 flex-1">
                {notification.target_url ? (
                  <Link
                    href={notification.target_url}
                    onClick={() => void markRead(notification)}
                    className="block"
                  >
                    <span className="font-semibold text-brand-900">{notification.message}</span>
                    <time className="mt-1 block text-xs text-slate-400" dateTime={notification.created_at}>
                      {new Date(notification.created_at).toLocaleString()}
                    </time>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => void markRead(notification)}
                    className="block w-full text-left"
                  >
                    <span className="font-semibold text-brand-900">{notification.message}</span>
                    <time className="mt-1 block text-xs text-slate-400" dateTime={notification.created_at}>
                      {new Date(notification.created_at).toLocaleString()}
                    </time>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => void deleteNotification(notification)}
                aria-label={`Delete notification: ${notification.message}`}
                className="shrink-0 rounded-lg border border-rose-200 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
