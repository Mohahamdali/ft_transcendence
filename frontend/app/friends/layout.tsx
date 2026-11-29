"use client";

import { FriendsProvider } from "@/components/friends/FriendsProvider";

export default function FriendsLayout({ children }: { children: React.ReactNode }) {
  return <FriendsProvider>{children}</FriendsProvider>;
}
