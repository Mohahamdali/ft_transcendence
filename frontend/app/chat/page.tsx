"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/components/use-current-user";
import { Avatar } from "@/components/ui";
import { apiDelete, apiPost } from "@/lib/api";
import { useCall } from "@/components/calls/call-provider";
import { GroupIcon, InfoIcon, MessageCircleIcon, PhoneIcon, SearchIcon, UsersIcon, VideoIcon } from "@/components/icons";
import { GroupInfoDialog, NewGroupDialog } from "@/components/chat/group-dialog";
import { ChatComposer } from "@/components/chat/chat-composer";
import { MessageList } from "@/components/chat/message-list";
import { messagePreview, withLastMessage, type Contact } from "@/components/chat/types";
import { useConversation } from "@/components/chat/use-conversation";
import { NewGameDialog } from "@/components/games/new-game-dialog";
import { formatChatTime } from "@/lib/chat-time";
import { useI18n } from "@/lib/i18n";

function formatLastSeen(
  lastSeen: string | null | undefined,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  if (!lastSeen) return t("chat.offline");
  const diffMs = Date.now() - new Date(lastSeen).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return t("chat.offline");
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return t("chat.lastSeenNow");
  if (minutes < 60) return t("chat.lastSeenMinutes", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("chat.lastSeenHours", { count: hours });
  const days = Math.floor(hours / 24);
  return t("chat.lastSeenDays", { count: days });
}

const FILTERS = [
  ["all", "chat.filterAll"],
  ["unread", "chat.filterUnread"],
  ["groups", "chat.filterGroups"],
] as const;

export default function ChatPage() {
  const { user, loading } = useCurrentUser();
  const { t, locale } = useI18n();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [activeContact, setActiveContact] = useState<Contact | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [listError, setListError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"new" | "info" | "game" | null>(null);
  const { start: startCall, busy: inCall } = useCall();
  const requestedRoomRef = useRef<string | null>(null);
  const requestedUserIdRef = useRef<number | null>(null);

  const conversation = useConversation({
    contact: activeContact,
    username: user?.username,
    onMessage: (roomName, message) =>
      setContacts((current) => withLastMessage(current, roomName, message, user?.username)),
  });
  const { messages, messagesEndRef } = conversation;

  const loadContacts = async () => {
    try {
      const res = await fetch("/api/chat/contacts/", { credentials: "same-origin" });
      if (!res.ok) {
        setListError(t("chat.contactsError"));
        return;
      }
      let data: Contact[] = await res.json();

      const requestedUserId = requestedUserIdRef.current;
      if (requestedUserId !== null && !data.some((contact) => contact.id === requestedUserId)) {
        const started = await apiPost<{ name?: string }>("/api/chat/conversations/", {
          recipient_id: requestedUserId,
        });
        if (!started.ok || !started.data?.name) {
          setListError(t("chat.startConversationError"));
          return;
        }

        requestedRoomRef.current = started.data.name;
        requestedUserIdRef.current = null;
        const refreshed = await fetch("/api/chat/contacts/", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!refreshed.ok) {
          setListError(t("chat.contactsError"));
          return;
        }
        data = await refreshed.json();
      }

      setContacts(data);
      setListError(null);
      setActiveContact((current) => {
        const requestedRoom = requestedRoomRef.current;
        const requestedContact = requestedRoom
          ? data.find((contact) => contact.room_name === requestedRoom)
          : requestedUserId !== null
            ? data.find((contact) => contact.id === requestedUserId)
            : current
              ? data.find((contact) => contact.room_name === current.room_name) ?? current
              : undefined;
        if (requestedContact) {
          requestedRoomRef.current = null;
          requestedUserIdRef.current = null;
        }
        return requestedContact ?? current;
      });
    } catch {
      setListError(t("chat.connectionError"));
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    requestedRoomRef.current = params.get("room");
    const requestedUserId = Number(params.get("user"));
    requestedUserIdRef.current =
      params.get("user") && !Number.isNaN(requestedUserId) ? requestedUserId : null;
  }, []);

  useEffect(() => {
    if (user) {
      loadContacts();
      const interval = setInterval(loadContacts, 8000);
      return () => clearInterval(interval);
    }
  }, [user, t]);

  const toggleBlock = async () => {
    if (!activeContact) return;
    try {
      const path = `/api/chat/blocks/${activeContact.id}/`;
      const result = activeContact.blocked_by_me
        ? await apiDelete(path)
        : await apiPost(path);
      if (!result.ok) {
        conversation.setError(t("chat.blockError"));
        return;
      }
      const blockedByMe = !activeContact.blocked_by_me;
      setContacts((previous) =>
        previous.map((contact) =>
          contact.room_name === activeContact.room_name
            ? { ...contact, blocked_by_me: blockedByMe }
            : contact
        )
      );
      setActiveContact((current) =>
        current?.room_name === activeContact.room_name
          ? { ...current, blocked_by_me: blockedByMe }
          : current
      );
      conversation.setError(null);
    } catch {
      conversation.setError(t("chat.connectionError"));
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <div className="rounded-3xl bg-white p-8 shadow-xl shadow-brand-900/10 ring-1 ring-brand-100">
          <h2 className="text-xl font-bold text-brand-900">{t("chat.title")}</h2>
          <p className="mt-2 text-sm text-slate-500">
            {t("chat.loginToSeeMessages")}
          </p>
        </div>
      </div>
    );
  }

  const query = searchQuery.trim().toLowerCase();
  const filteredContacts = contacts.filter(
    (contact) =>
      (contact.username.toLowerCase().includes(query) || contact.display_name.toLowerCase().includes(query)) &&
      (filter === "all" || (filter === "unread" ? contact.unread_count > 0 : contact.is_group)),
  );
  const iconButton = "grid h-10 w-10 place-items-center rounded-full text-brand-600 transition hover:bg-brand-50";

  return (
    <main className="w-full">
      <div className="flex h-[calc(100dvh-11rem)] min-h-[32rem] overflow-hidden rounded-3xl bg-white shadow-[var(--card-shadow)]">
        <aside
          className={`w-full min-h-0 shrink-0 flex-col border-e border-slate-100 bg-white sm:w-72 2xl:w-96 ${
            activeContact ? "hidden sm:flex" : "flex"
          }`}
        >
          <div className="space-y-3 p-4 pb-3">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">{t("chat.pageTitle")}</h1>
                <p className="text-xs text-slate-500">
                  {t("chat.onlineCount", { count: contacts.filter((c) => c.is_online).length })}
                </p>
              </div>
              <div className="flex">
                <Link href="/search" aria-label={t("chat.findPeople")} title={t("chat.findPeople")} className={iconButton}>
                  <UsersIcon className="h-5 w-5" />
                </Link>
                <button type="button" onClick={() => setDialog("new")} aria-label={t("groupChat.new")} title={t("groupChat.new")} className={iconButton}>
                  <GroupIcon />
                </button>
              </div>
            </div>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute start-3.5 top-3 h-4 w-4 text-slate-500" />
              <input
                type="search"
                aria-label={t("chat.searchConversations")}
                placeholder={t("chat.searchConversations")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10 w-full rounded-full bg-slate-100 pe-4 ps-10 text-sm text-brand-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </div>
            <div role="group" aria-label={t("chat.filter")} className="grid grid-cols-3 rounded-full bg-[var(--fill)] p-1 text-sm font-semibold">
              {FILTERS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={`truncate rounded-full px-2 py-1.5 transition ${filter === value ? "bg-white shadow-sm" : "text-slate-600"}`}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            {listError && (
              <p role="alert" className="text-xs text-rose-600">
                {listError}
              </p>
            )}
          </div>

          <div className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
            {filteredContacts.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                {contacts.length === 0
                  ? t("chat.noConversationStart")
                  : t(query ? "chat.noConversationSearch" : "chat.nothingHere")}
              </div>
            ) : (
              filteredContacts.map((contact) => {
                const isSelected = activeContact?.room_name === contact.room_name;
                return (
                  <button
                    key={contact.room_name}
                    type="button"
                    onClick={() => setActiveContact(contact)}
                    className={`w-full flex items-center gap-3 rounded-2xl p-2.5 text-start transition ${
                      isSelected ? "bg-brand-100" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="relative">
                      <Avatar
                        name={contact.display_name}
                        src={contact.avatar}
                        className="h-12 w-12 text-base ring-2 ring-white"
                      />
                      {contact.is_online && (
                        <span className="absolute bottom-0 end-0 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-brand-900 truncate">
                          {contact.display_name}
                        </span>
                        {contact.last_message && (
                          <span className="ms-2 shrink-0 text-[11px] text-slate-500">
                            {formatChatTime(contact.last_message.sent_at, locale, t("chat.timeUnavailable"), t("chat.justNow"))}
                          </span>
                        )}
                      </div>
                      <p className={`mt-0.5 truncate text-[13px] ${contact.unread_count ? "font-semibold text-brand-900" : "text-slate-500"}`}>
                        {contact.last_message
                          ? messagePreview(contact.last_message, t)
                          : t("chat.start")}
                      </p>
                    </div>
                    {contact.unread_count > 0 && (
                      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">
                        {contact.unread_count}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <section
          className={`min-w-0 flex-1 flex-col bg-white ${
            activeContact ? "flex" : "hidden sm:flex"
          }`}
        >
          {activeContact ? (
            <>
              <header className="flex items-center justify-between gap-2 border-b border-slate-100 bg-white px-3 py-2.5 sm:px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveContact(null)}
                    aria-label={t("common.back")}
                    className="grid h-10 w-8 place-items-center text-brand-600 sm:hidden"
                  >
                    <span className="inline-block text-xl rtl:-scale-x-100">←</span>
                  </button>
                  <div className="relative">
                    <Avatar
                      name={activeContact.display_name}
                      src={activeContact.avatar}
                      className="h-10 w-10 text-base"
                    />
                    {activeContact.is_online && (
                      <span className="absolute bottom-0 end-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
                    )}
                  </div>
                  <div className="min-w-0">
                    {activeContact.is_group ? (
                      <span className="block truncate text-sm font-bold leading-tight">{activeContact.display_name}</span>
                    ) : (
                      <Link
                        href={`/profile/${activeContact.id}`}
                        className="block truncate text-sm font-bold leading-tight hover:underline"
                      >
                        {activeContact.display_name}
                      </Link>
                    )}
                    <p className="text-xs text-slate-500">
                      {activeContact.is_group
                        ? t("groups.memberCount", { count: activeContact.member_count ?? 0 })
                        : activeContact.blocked_by_me
                        ? t("chat.blockedYou")
                        : activeContact.blocked_me
                          ? t("chat.blockedBy")
                          : activeContact.is_online ? (
                        <span className="text-emerald-600 font-medium">{t("common.online")}</span>
                      ) : (
                        formatLastSeen(activeContact.last_seen, t)
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  {activeContact.is_group ? (
                    <button
                      type="button"
                      onClick={() => setDialog("info")}
                      aria-label={t("groupChat.info")}
                      title={t("groupChat.info")}
                      className="grid h-10 w-10 place-items-center rounded-full text-brand-600 transition hover:bg-brand-50"
                    >
                      <InfoIcon className="h-6 w-6" />
                    </button>
                  ) : (
                    <>
                      {!activeContact.blocked_by_me &&
                        !activeContact.blocked_me &&
                        ([false, true] as const).map((video) => (
                          <button
                            key={String(video)}
                            type="button"
                            disabled={inCall}
                            onClick={() =>
                              startCall(
                                {
                                  id: activeContact.id as number,
                                  username: activeContact.username,
                                  avatar: activeContact.avatar,
                                },
                                video,
                              )
                            }
                            aria-label={t(video ? "calls.video" : "calls.voice")}
                            title={t(video ? "calls.video" : "calls.voice")}
                            className="grid h-10 w-10 place-items-center rounded-full text-brand-600 transition hover:bg-brand-50 disabled:opacity-40"
                          >
                            {video ? <VideoIcon className="h-6 w-6" /> : <PhoneIcon className="h-[1.375rem] w-[1.375rem]" />}
                          </button>
                        ))}
                      <button
                        type="button"
                        onClick={toggleBlock}
                        disabled={activeContact.blocked_me}
                        className="rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {activeContact.blocked_by_me ? t("chat.unblock") : t("chat.block")}
                      </button>
                    </>
                  )}
                </div>
              </header>

              <div className="flex-1 space-y-3 overflow-y-auto p-3 sm:p-5">
                {conversation.error && (
                  <p role="alert" className="text-sm text-rose-600">
                    {conversation.error}
                  </p>
                )}
                {activeContact.blocked_by_me || activeContact.blocked_me ? (
                  <div className="flex h-full items-center justify-center text-center text-sm text-slate-500">
                    {t("chat.unavailableBlocked")}
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <Avatar
                      name={activeContact.display_name}
                      src={activeContact.avatar}
                      className="mb-2 h-16 w-16 text-2xl"
                    />
                    <h3 className="font-bold text-brand-900">{activeContact.display_name}</h3>
                    <p className="text-xs text-slate-400 max-w-xs mt-1">
                      {t("chat.firstMessage")}
                    </p>
                  </div>
                ) : (
                  <MessageList conversation={conversation} contact={activeContact} user={user} avatars />
                )}
                <div ref={messagesEndRef} />
              </div>

              {activeContact.blocked_by_me || activeContact.blocked_me ? null : (
                <ChatComposer
                  key={activeContact.room_name}
                  roomName={activeContact.room_name}
                  {...conversation.composer}
                  onPlay={activeContact.is_group ? undefined : () => setDialog("game")}
                />
              )}
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <div className="mb-3 grid h-16 w-16 place-items-center rounded-full bg-brand-50 text-brand-600">
                <MessageCircleIcon className="h-7 w-7" />
              </div>
              <h2 className="text-lg font-bold text-brand-900">{t("chat.yourMessages")}</h2>
              <p className="mt-1 max-w-xs text-sm text-slate-500">
                {t("chat.chooseConversation")}
              </p>
              <Link
                href="/search"
                className="mt-4 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                {t("chat.findPeople")}
              </Link>
            </div>
          )}
        </section>

      </div>
      {dialog === "new" && (
        <NewGroupDialog
          user={user}
          onClose={() => setDialog(null)}
          onCreated={(roomName) => {
            requestedRoomRef.current = roomName;
            setDialog(null);
            void loadContacts();
          }}
        />
      )}
      {dialog === "game" && activeContact?.id != null && (
        <NewGameDialog
          userId={user.id}
          opponentId={activeContact.id}
          onClose={() => setDialog(null)}
          onCreated={() => setDialog(null)}
        />
      )}
      {dialog === "info" && activeContact?.is_group && (
        <GroupInfoDialog
          roomName={activeContact.room_name}
          user={user}
          onClose={() => setDialog(null)}
          onChanged={() => void loadContacts()}
          onLeft={() => {
            setDialog(null);
            setActiveContact(null);
            void loadContacts();
          }}
        />
      )}
    </main>
  );
}
