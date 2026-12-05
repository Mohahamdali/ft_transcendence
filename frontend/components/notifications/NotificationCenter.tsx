"use client";

// TEMPORARY placeholder so the frontend builds.
// Replace this file with the real NotificationCenter when it is pushed.
export function NotificationCenter({ userId }: { userId: number }) {
  return (
    <p data-user-id={userId} className="mx-auto max-w-xl rounded-2xl bg-white p-8 text-center text-brand-900">
      Notifications are coming soon.
    </p>
  );
}
