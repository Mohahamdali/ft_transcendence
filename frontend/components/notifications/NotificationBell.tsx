"use client";

import { useEffect, useState } from "react";
import { badgeLabel, installAudioUnlock, playNotificationSound } from "@/lib/sound";

async function fetchUnreadCount(): Promise<number | null> {
  try {
    const response = await fetch("/api/notifications/unread-count/", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = await response.json();
    return typeof data.count === "number" ? data.count : null;
  } catch {
    return null;
  }
}

/** Bell icon with a red unread badge (+1, +2, …) and a sound on new notifications. */
export function NotificationBell() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const refresh = () =>
      fetchUnreadCount().then((value) => {
        if (!cancelled && value !== null) setCount(value);
      });

    refresh();
    installAudioUnlock();

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${protocol}//${window.location.host}/ws/notifications/`);
    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "notification" && data.notification) {
          if (!data.notification.is_read) {
            setCount((current) => current + 1);
            playNotificationSound();
          }
        } else if (data.type === "read_all") {
          setCount(0);
        } else if (data.type === "read_state") {
          refresh();
        }
      } catch {
        // Ignore malformed server events.
      }
    };

    return () => {
      cancelled = true;
      socket.close();
    };
  }, []);

  return (
    <span className="relative inline-flex">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {count > 0 && (
        <span
          aria-label={`${count} unread notifications`}
          className="absolute -right-2.5 -top-2 min-w-[1.15rem] rounded-full bg-red-600 px-1 text-center text-[0.65rem] font-bold leading-[1.15rem] text-white ring-2 ring-white"
        >
          {badgeLabel(count)}
        </span>
      )}
    </span>
  );
}
