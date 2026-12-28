"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import { ChatComposer } from "@/components/chat/chat-composer";
import { MessageList } from "@/components/chat/message-list";
import { messagePreview, withLastMessage, type Contact } from "@/components/chat/types";
import { useConversation } from "@/components/chat/use-conversation";
import { NewGameDialog } from "@/components/games/new-game-dialog";
import { formatChatTime } from "@/lib/chat-time";
import { useI18n } from "@/lib/i18n";

function MessagesIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6a7.5 7.5 0 1 1 17-3.5Z" strokeLinejoin="round" />
      <path d="M8 11h8M8 14h5" strokeLinecap="round" />
    </svg>
  );
}

export default function MessengerPanel() {
  const { user } = useCurrentUser();
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [activeContact, setActiveContact] = useState<Contact | null>(null);
  const [search, setSearch] = useState("");
  const [inviting, setInviting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const conversation = useConversation({
    contact: activeContact,
    username: user?.username,
    enabled: open,
    onMessage: (roomName, message) =>
      setContacts((current) => withLastMessage(current, roomName, message, user?.username)),
  });
  const { messages, connected, messagesEndRef } = conversation;
  const error = loadError ?? conversation.error;

  useEffect(() => {
    if (!user) {
      setContacts([]);
      return;
    }

    let active = true;
    const loadContacts = async () => {
      try {
        const response = await fetch("/api/chat/contacts/", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!response.ok) throw new Error(t("chat.loadError"));
        const data: Contact[] = await response.json();
        if (active) {
          setContacts(data);
          setActiveContact((current) =>
            current ? data.find((contact) => contact.room_name === current.room_name) ?? current : null,
          );
          setLoadError(null);
        }
      } catch (cause) {
        if (active) {
          setLoadError(cause instanceof Error ? cause.message : t("chat.loadError"));
        }
      }
    };

    void loadContacts();
    const interval = window.setInterval(loadContacts, 15000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user?.id, t]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      // Open dialogs handle Escape themselves.
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) closePanel();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open, connected]);

  function closePanel() {
    conversation.stopTyping();
    setOpen(false);
    setActiveContact(null);
    setSearch("");
  }

  const hasUnread = contacts.some((contact) => contact.unread_count > 0);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("messages-unread", { detail: hasUnread }));
  }, [hasUnread]);

  const filteredContacts = contacts.filter((contact) => {
    const term = search.trim().toLowerCase();
    return (
      !term ||
      contact.display_name.toLowerCase().includes(term) ||
      contact.username.toLowerCase().includes(term)
    );
  });

  return (
    <>
      <button
        type="button"
        aria-label={t("navigation.messages")}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={`relative hidden items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold transition hover:bg-brand-50 sm:inline-flex sm:px-3 ${
          open ? "bg-brand-50 text-brand-700" : "text-slate-600"
        }`}
      >
        <MessagesIcon />
        <span className="hidden lg:inline">{t("navigation.messages")}</span>
        {hasUnread && (
          <span className="absolute end-1 top-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
        )}
      </button>

      {open && (
        <div className="fixed inset-x-2 bottom-3 top-[4.5rem] z-50 flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:end-6 sm:top-[4.75rem] sm:h-[80vh] sm:max-h-[42rem] sm:w-[25rem]">
          <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              {activeContact && (
                <button
                  type="button"
                  onClick={() => {
                    conversation.stopTyping();
                    setActiveContact(null);
                  }}
                  aria-label={t("common.back")}
                  className="rounded-lg px-2 py-1 text-slate-500 transition hover:bg-slate-100"
                >
                  <span className="inline-block rtl:-scale-x-100">←</span>
                </button>
              )}
              {activeContact ? (
                <Link
                  href={activeContact.is_group ? `/chat?room=${activeContact.room_name}` : `/profile/${activeContact.id}`}
                  onClick={closePanel}
                  className="flex min-w-0 items-center gap-2"
                >
                  <Avatar name={activeContact.display_name} src={activeContact.avatar} className="h-9 w-9 text-xs" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-brand-900">
                      {activeContact.display_name}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {activeContact.is_group
                        ? t("groups.memberCount", { count: activeContact.member_count ?? 0 })
                        : activeContact.is_online ? t("common.online") : "Messenger"}
                    </span>
                  </span>
                </Link>
              ) : (
                <h2 className="text-lg font-bold text-brand-900">Messenger</h2>
              )}
            </div>
            <button
              type="button"
              onClick={closePanel}
              aria-label={t("chat.closeMessenger")}
              className="grid h-9 w-9 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-brand-900"
            >
              <span aria-hidden="true">×</span>
            </button>
          </header>

          {activeContact ? (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4">
                {activeContact.blocked_by_me || activeContact.blocked_me ? (
                  <p className="rounded-xl bg-white p-3 text-center text-sm text-slate-500">
                    {t("chat.unavailable")}
                  </p>
                ) : messages.length ? (
                  user && <MessageList conversation={conversation} contact={activeContact} user={user} />
                ) : (
                  <p className="py-8 text-center text-sm text-slate-500">
                    {connected ? t("chat.start") : t("chat.connecting")}
                  </p>
                )}
                {error && <p role="alert" className="text-center text-xs text-rose-600">{error}</p>}
                <div ref={messagesEndRef} />
              </div>
              {!activeContact.blocked_by_me && !activeContact.blocked_me && (
                <ChatComposer
                  key={activeContact.room_name}
                  roomName={activeContact.room_name}
                  {...conversation.composer}
                  onPlay={activeContact.is_group ? undefined : () => setInviting(true)}
                />
              )}
            </>
          ) : (
            <>
              <div className="border-b border-slate-100 p-3">
                <label htmlFor="conversation-search" className="sr-only">{t("chat.searchConversations")}</label>
                <input
                  id="conversation-search"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t("chat.searchConversations")}
                  className="w-full rounded-full bg-slate-100 px-4 py-2.5 text-sm outline-none transition focus:ring-2 focus:ring-brand-500/25"
                />
              </div>
              {error && <p role="alert" className="px-4 pt-3 text-xs text-rose-600">{error}</p>}
              <div className="flex-1 overflow-y-auto">
                {filteredContacts.length ? (
                  filteredContacts.map((contact) => (
                    <button
                      key={contact.room_name}
                      type="button"
                      onClick={() => {
                        setActiveContact(contact);
                      }}
                      className="flex w-full items-center gap-3 border-b border-slate-50 px-4 py-3 text-start transition hover:bg-slate-50"
                    >
                      <span className="relative shrink-0">
                        <Avatar name={contact.display_name} src={contact.avatar} className="h-12 w-12 text-sm" />
                        {contact.is_online && (
                          <span className="absolute bottom-0 end-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-brand-900">
                            {contact.display_name}
                          </span>
                          {contact.last_message && (
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {formatChatTime(contact.last_message.sent_at, locale, t("chat.timeUnavailable"), t("chat.justNow"))}
                            </span>
                          )}
                        </span>
                        <span className="mt-1 block truncate text-xs text-slate-500">
                          {contact.last_message
                            ? messagePreview(contact.last_message, t)
                            : t("chat.start")}
                        </span>
                      </span>
                      {contact.unread_count > 0 && (
                        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">
                          {contact.unread_count}
                        </span>
                      )}
                    </button>
                  ))
                ) : (
                  <p className="px-5 py-10 text-center text-sm text-slate-500">
                    {contacts.length
                      ? t("chat.emptySearch")
                      : t("chat.empty")}
                  </p>
                )}
              </div>
              <Link
                href="/chat"
                onClick={closePanel}
                className="border-t border-slate-100 px-4 py-3 text-center text-sm font-semibold text-brand-700 transition hover:bg-brand-50"
              >
                {t("chat.openFull")}
              </Link>
            </>
          )}
        </div>
      )}
      {inviting && user && activeContact?.id != null && (
        <NewGameDialog
          userId={user.id}
          opponentId={activeContact.id}
          onClose={() => setInviting(false)}
          onCreated={() => setInviting(false)}
        />
      )}
    </>
  );
}
