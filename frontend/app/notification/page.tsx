"use client";

import { useCurrentUser } from "@/components/use-current-user";
import { NotificationCenter } from "@/components/notifications/NotificationCenter";

export function NotificationsPageContent() {
  const { user, loading } = useCurrentUser();

  if (loading) {
    return (
      <p role="status" className="mx-auto p-8 text-sm text-slate-500">
        Loading your account…
      </p>
    );
  }
  if (!user) {
    return (
      <p className="mx-auto max-w-xl rounded-2xl bg-white p-8 text-center text-brand-900">
        Sign in to view your notifications.
      </p>
    );
  }
  return <NotificationCenter userId={user.id} />;
}




import { NotificationsPageContent } from "./page-content";

export default function NotificationsPage() {
  return <NotificationsPageContent />;
}

//
//