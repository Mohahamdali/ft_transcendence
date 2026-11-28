"use client";

import { FriendsProvider } from "@/components/friends/FriendsProvider";

export default function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <FriendsProvider>
      {children}
    </FriendsProvider>
  );
}
