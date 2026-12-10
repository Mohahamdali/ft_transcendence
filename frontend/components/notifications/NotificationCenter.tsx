"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiPatch, apiPost } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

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
  const { t, locale } = useI18n();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadNotifications() {
    try {
      const response = await fetch("/api/notifications/?page_size=50", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error(t("errors.loadNotifications"));
      const data = await response.json();
      if (!Array.isArray(data.results)) throw new Error(t("errors.invalidResponse"));
      setItems((current) => {
        const notifications = new Map(current.map((item) => [item.id, item]));
        data.results.forEach((item: Notification) => notifications.set(item.id, item));
        return [...notifications.values()].sort(
          (first, second) =>
            new Date(second.created_at).getTime() - new Date(first.created_at).getTime(),
        );
      });
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t("errors.loadNotifications"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, [userId, t]);

  useEffect(() => {
    const onNotification = (event: Event) => {
      const notification = (event as CustomEvent<Notification>).detail;
      if (!notification?.id) return;
      setItems((current) => [
        notification,
        ...current.filter((item) => item.id !== notification.id),
      ]);
    };
    window.addEventListener("notification-received", onNotification);
    return () => window.removeEventListener("notification-received", onNotification);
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
      window.dispatchEvent(new Event("notifications-read"));
    }
  }

  async function markAllRead() {
    const result = await apiPost("/api/notifications/read-all/");
    if (result.ok) {
      setItems((current) => current.map((item) => ({ ...item, is_read: true })));
      window.dispatchEvent(new Event("notifications-read"));
    }
  }

  function notificationMessage(notification: Notification) {
    const key = `notifications.event.${notification.event_type}`;
    return t(key, {
      actor: notification.actor_username ?? t("notifications.someone"),
    });
  }

  return (
    <section className="mx-auto w-full max-w-2xl rounded-3xl bg-white p-5 shadow-xl shadow-brand-900/10 ring-1 ring-brand-100 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-brand-900">{t("notifications.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("notifications.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
        >
          {t("notifications.markAllRead")}
        </button>
      </div>

      {loading ? (
        <p className="mt-8 text-sm text-slate-500">{t("notifications.loading")}</p>
      ) : error ? (
        <p role="alert" className="mt-8 text-sm text-rose-600">{error}</p>
      ) : items.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          {t("notifications.caughtUp")}
        </p>
      ) : (
        <div className="mt-6 divide-y divide-slate-100">
          {items.map((notification) => (
            <button
              type="button"
              key={notification.id}
              onClick={() => markRead(notification)}
              className={`block w-full rounded-xl px-3 py-4 text-start transition hover:bg-brand-50 ${
                notification.is_read ? "" : "bg-brand-50/60"
              }`}
            >
              {notification.target_url ? (
                <Link href={notification.target_url} className="block">
                  <span className="font-semibold text-brand-900">{notificationMessage(notification)}</span>
                  <time className="mt-1 block text-xs text-slate-400" dateTime={notification.created_at}>
                    {new Date(notification.created_at).toLocaleString(locale)}
                  </time>
                </Link>
              ) : (
                <>
                  <span className="font-semibold text-brand-900">{notificationMessage(notification)}</span>
                  <time className="mt-1 block text-xs text-slate-400" dateTime={notification.created_at}>
                    {new Date(notification.created_at).toLocaleString(locale)}
                  </time>
                </>
              )}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
