"use client";

// Merge "friends you have never chatted with" into the chat contact list,
// so a new friend shows up in Messages right away (like Facebook).

import { avatarSrc, fetchUserFriends } from "@/lib/profile";

export type ChatContactBase = {
  id: number;
  username: string;
  display_name: string;
  avatar: string | null;
  is_online: boolean;
  last_seen?: string | null;
  room_name: string;
  last_message: { content: string; time: string | null; is_me: boolean } | null;
  blocked_by_me: boolean;
  blocked_me: boolean;
  unread_count: number;
  /** true = friend with no conversation yet ("Say hello 👋"). */
  is_new_friend?: boolean;
};

/** Same room name format as the backend: dm_<smallest id>_<biggest id>. */
export function directRoomName(a: number, b: number): string {
  const [first, second] = a < b ? [a, b] : [b, a];
  return `dm_${first}_${second}`;
}

/** Add friends that have no conversation yet at the end of the contact list. */
export async function withFriends<T extends ChatContactBase>(contacts: T[], myId: number): Promise<T[]> {
  try {
    const data = await fetchUserFriends(myId);
    const known = new Set(contacts.map((contact) => contact.id));
    const extra = data.friends
      .filter((friend) => friend.id !== myId && !known.has(friend.id))
      .map(
        (friend) =>
          ({
            id: friend.id,
            username: friend.username,
            display_name: friend.username,
            avatar: avatarSrc(friend.avatar),
            is_online: Boolean(friend.is_online),
            last_seen: null,
            room_name: directRoomName(myId, friend.id),
            last_message: null,
            blocked_by_me: false,
            blocked_me: false,
            unread_count: 0,
            is_new_friend: true,
          }) as T,
      );
    return [...contacts, ...extra];
  } catch {
    // If friends can't be loaded, still show the normal conversations.
    return contacts;
  }
}
