"use client";

import { PROFILE_CHANGED_EVENT, avatarSrc, fetchUserProfile } from "@/lib/profile";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Friendship, Person } from "./types";

type FriendsValue = {
  currentUser: Person | null;
  users: Person[];
  friends: Person[];
  invitations: { person: Person; requestId: number }[];
  sentIds: string[];
  rejectedIds: string[];
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  sendRequest: (id: string) => Promise<void>;
  acceptRequest: (requestId: number) => Promise<void>;
  rejectRequest: (requestId: number) => Promise<void>;
  removeFriend: (id: string) => Promise<void>;
  getUser: (id: string) => Person | undefined;
  sentRequests: { person: Person; requestId: number }[];
  cancelRequest: (requestId: number) => Promise<void>;
  dismissedIds: string[];
  dismissSuggestion: (id: string) => void;
};

const FriendsContext = createContext<FriendsValue | null>(null);

async function api(path: string, init: RequestInit = {}) {
  const response = await fetch(`/api/friends/${path}`, {
    ...init, credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || data.detail || `Request failed (${response.status})`);
  return data;
}

async function post(path: string, body: object) {
  await fetch("/api/users/csrf/", { credentials: "same-origin", cache: "no-store" });
  const token = document.cookie.split("; ").find((item) => item.startsWith("csrftoken="))?.split("=")[1];
  return api(path, {
    method: "POST", body: JSON.stringify(body),
    headers: token ? { "X-CSRFToken": decodeURIComponent(token) } : {},
  });
}

export function FriendsProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<Person | null>(null);
  const [users, setUsers] = useState<Person[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [incoming, setIncoming] = useState<Friendship[]>([]);
  const [sent, setSent] = useState<Friendship[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

const refresh = useCallback(async () => {
  setError("");

  try {
    const meResponse = await fetch("/api/users/me/", {
      credentials: "same-origin",
      cache: "no-store",
    });

    if (!meResponse.ok) {
      throw new Error("Connectez-vous pour accéder à vos amis.");
    }

    const me = await meResponse.json();

    const [myProfile, people, friendRows, requests, sentRows] =
      await Promise.all([
        fetchUserProfile(me.id).catch(() => null),
        api("users/"),
        api(""),
        api("requests/"),
        api("sent-requests/"),
      ]);

    setCurrentUser({
      id: String(me.id),
      name: me.username,
      avatar: avatarSrc(myProfile?.avatar),
    });

    const usersWithProfiles = await Promise.all(
      people.map(async (u: { id: number; username: string; is_online?: boolean | null; mutual_count?: number; mutual_friends?: { id: number; username: string }[] }) => {
        const profile = await fetchUserProfile(u.id).catch(() => null);

        return {
          id: String(u.id),
          name: u.username,
          avatar: avatarSrc(profile?.avatar),
          cover: avatarSrc(profile?.cover),
          bio: profile?.bio ?? "",
          location: profile?.location ?? "",
          dateOfBirth: profile?.date_of_birth ?? null,
          isOnline: u.is_online ?? null,
          mutualCount: u.mutual_count ?? 0,
          mutualFriends: (u.mutual_friends ?? []).map((m) => ({
            id: String(m.id),
            name: m.username,
          })),
        };
      })
    );

    setUsers(usersWithProfiles);
    setFriendships(friendRows);
    setIncoming(requests);
    setSent(sentRows);

  } catch (e) {
    setError(
      e instanceof Error
        ? e.message
        : "Une erreur est survenue."
    );
  } finally {
    setLoading(false);
  }
}, []);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    const onProfileChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; avatar?: string | null }>).detail;
      if (!detail?.userId) {
        void refresh();
        return;
      }
      const rawAvatar = avatarSrc(detail.avatar);
      const nextAvatar = rawAvatar
        ? `${rawAvatar}${rawAvatar.includes("?") ? "&" : "?"}v=${Date.now()}`
        : null;
      setCurrentUser((prev) =>
        prev && prev.id === detail.userId ? { ...prev, avatar: nextAvatar } : prev
      );
      setUsers((prev) =>
        prev.map((u) => (u.id === detail.userId ? { ...u, avatar: nextAvatar } : u))
      );
    };
    window.addEventListener(PROFILE_CHANGED_EVENT, onProfileChanged);
    const onFriendsChanged = () => {
      void refresh();
    };
    window.addEventListener("friends-changed", onFriendsChanged);
    const onUserStatusChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; isOnline?: boolean }>).detail;
      if (!detail?.userId) return;
      setUsers((prev) =>
        prev.map((u) =>
          u.id === detail.userId && u.isOnline !== null && u.isOnline !== undefined
            ? { ...u, isOnline: Boolean(detail.isOnline) }
            : u
        )
      );
    };
    window.addEventListener("user-status-changed", onUserStatusChanged);
    return () => {
      window.removeEventListener(PROFILE_CHANGED_EVENT, onProfileChanged);
      window.removeEventListener("friends-changed", onFriendsChanged);
      window.removeEventListener("user-status-changed", onUserStatusChanged);
    };
  }, [refresh]);

  useEffect(() => {
    if (!currentUser) return;
    try {
      const saved = localStorage.getItem(`dismissed_suggestions_${currentUser.id}`);
      if (saved) setDismissedIds(JSON.parse(saved));
    } catch {
      // ignore storage errors
    }
  }, [currentUser]);

  const dismissSuggestion = useCallback((id: string) => {
    setDismissedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      if (currentUser) {
        try {
          localStorage.setItem(`dismissed_suggestions_${currentUser.id}`, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
      }
      return next;
    });
  }, [currentUser]);

  const getUser = useCallback((id: string) => users.find((u) => u.id === id) ??
    (currentUser?.id === id ? currentUser : undefined), [users, currentUser]);

  const friends = useMemo(() => {
    if (!currentUser) return [];
    const ids = friendships.map((f) => String(f.sender) === currentUser.id ? String(f.receiver) : String(f.sender));
    const seen = new Set<string>();
    const uniqueIds = ids.filter((id) => {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    return uniqueIds.map(getUser).filter((u): u is Person => Boolean(u));
  }, [friendships, currentUser, getUser]);

  const invitations = useMemo(() => incoming.map((r) => ({
    person: getUser(String(r.sender)) ?? { id: String(r.sender), name: r.sender_username, avatar: null },
    requestId: r.id,
  })), [incoming, getUser]);

  const sentRequests = useMemo(() => sent
  .filter((r) => r.status === "pending")
  .map((r) => ({
    person: getUser(String(r.receiver)) ?? {
      id: String(r.receiver),
      name: r.receiver_username,
      avatar: null,
    },
    requestId: r.id,
  })),
  [sent, getUser]
);

  const runAction = useCallback(async (action: () => Promise<unknown>) => {
    setError("");
    try { await action(); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Une erreur est survenue."); }
  }, [refresh]);

  const value: FriendsValue = {
    currentUser, users, friends, invitations, sentIds: sent.filter((r) => r.status === "pending").map((r) => String(r.receiver)),
    rejectedIds: sent.filter((r) => r.status === "rejected").map((r) => String(r.receiver)),
    loading, error, refresh: async () => refresh(),
    sendRequest: (id) => runAction(() => post("send-request/", { receiver_id: Number(id) })),
    acceptRequest: (id) => runAction(() => post(`accept-request/${id}/`, {})),
    rejectRequest: (id) => runAction(() => post(`reject-request/${id}/`, {})),
    removeFriend: (id) => runAction(() => post("remove/", { friend_id: Number(id) })),
    getUser,
    sentRequests,

    cancelRequest: (id) =>
    runAction(() => post(`cancel-request/${id}/`, {})),
    dismissedIds,
    dismissSuggestion,
  };
  return <FriendsContext.Provider value={value}>{children}</FriendsContext.Provider>;
}

export function useFriends() {
  const value = useContext(FriendsContext);
  if (!value) throw new Error("useFriends must be used inside FriendsProvider");
  return value;
}
