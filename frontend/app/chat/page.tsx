"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/components/use-current-user";
import { Avatar } from "@/components/ui";
import { apiDelete, apiPost } from "@/lib/api";
import { formatChatTime } from "@/lib/chat-time";
import { useI18n } from "@/lib/i18n";

type Contact = {
  id: number;
  username: string;
  display_name: string;
  avatar: string | null;
  is_online: boolean;
  last_seen?: string | null;
  room_name: string;
  last_message: {
    content: string;
    time: string | null;
    is_me: boolean;
  } | null;
  blocked_by_me: boolean;
  blocked_me: boolean;
  unread_count: number;
};

type ChatMsg = {
  id: number;
  username: string;
  message: string;
  created_at?: string;
  read_at?: string | null;
};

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

export default function ChatPage() {
  const { user, loading } = useCurrentUser();
  const { t, locale } = useI18n();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [activeContact, setActiveContact] = useState<Contact | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [inputText, setInputText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [connected, setConnected] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [typingUsername, setTypingUsername] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingSendTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingSentRef = useRef(false);
  const requestedRoomRef = useRef<string | null>(null);
  const requestedUserIdRef = useRef<number | null>(null);

  const loadContacts = async () => {
    try {
      const res = await fetch("/api/chat/contacts/", { credentials: "same-origin" });
      if (!res.ok) {
        setErrorMessage(t("chat.contactsError"));
        return;
      }
      let data: Contact[] = await res.json();

      const requestedUserId = requestedUserIdRef.current;
      if (requestedUserId !== null && !data.some((contact) => contact.id === requestedUserId)) {
        const started = await apiPost<{ name?: string }>("/api/chat/conversations/", {
          recipient_id: requestedUserId,
        });
        if (!started.ok || !started.data?.name) {
          setErrorMessage(t("chat.startConversationError"));
          return;
        }

        requestedRoomRef.current = started.data.name;
        requestedUserIdRef.current = null;
        const refreshed = await fetch("/api/chat/contacts/", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!refreshed.ok) {
          setErrorMessage(t("chat.contactsError"));
          return;
        }
        data = await refreshed.json();
      }

      setContacts(data);
      setErrorMessage(null);
      setActiveContact((current) => {
        const requestedRoom = requestedRoomRef.current;
        const requestedContact = requestedRoom
          ? data.find((contact) => contact.room_name === requestedRoom)
          : requestedUserId !== null
            ? data.find((contact) => contact.id === requestedUserId)
            : current
              ? data.find((contact) => contact.id === current.id) ?? current
              : undefined;
        if (requestedContact) {
          requestedRoomRef.current = null;
          requestedUserIdRef.current = null;
        }
        return requestedContact ?? current;
      });
    } catch {
      setErrorMessage(t("chat.connectionError"));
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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!user || !activeContact) return;

    setMessages([]);
    setConnected(false);
    setTypingUsername(null);
    if (activeContact.blocked_by_me || activeContact.blocked_me) return;

    let disposed = false;
    let retryDelay = 1000;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(
        `${protocol}//${window.location.host}/ws/chat/${activeContact.room_name}/`
      );
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        typingSentRef.current = false;
        retryDelay = 1000;
        setConnected(true);
        setErrorMessage(null);
        heartbeatTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "heartbeat" }));
          }
        }, 25000);
      };

      ws.onclose = (event) => {
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        if (disposed || wsRef.current !== ws) return;
        setConnected(false);
        wsRef.current = null;
        if (event.code === 4401 || event.code === 4403) {
          setErrorMessage(t("chat.accessError"));
          return;
        }
        setErrorMessage(t("chat.reconnecting"));
        retryTimer = setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 15000);
      };

      ws.onmessage = (event) => {
        if (wsRef.current !== ws) return;
        let data: {
          type?: string;
          messages?: ChatMsg[];
          id?: number;
          username?: string;
          message?: string;
          created_at?: string;
          message_ids?: number[];
          is_typing?: boolean;
        };
        try {
          data = JSON.parse(event.data);
        } catch {
          setErrorMessage(t("chat.malformed"));
          return;
        }

        if (data.type === "history" && Array.isArray(data.messages)) {
          setMessages(data.messages);
        } else if (data.type === "message" && data.id && data.username) {
          const newMessage: ChatMsg = {
            id: data.id,
            username: data.username,
            message: data.message ?? "",
            created_at: data.created_at,
            read_at: null,
          };
          setMessages((previous) =>
            previous.some((message) => message.id === newMessage.id)
              ? previous
              : [...previous, newMessage]
          );
          setContacts((previous) =>
            previous.map((contact) =>
              contact.id === activeContact.id
                ? {
                    ...contact,
                    last_message: {
                      content: newMessage.message,
                      time: data.created_at || t("chat.justNow"),
                      is_me: data.username === user.username,
                    },
                  }
                : contact
            )
          );
        } else if (data.type === "read_receipt" && Array.isArray(data.message_ids)) {
          const readIds = new Set(data.message_ids);
          setMessages((previous) =>
            previous.map((message) =>
              readIds.has(message.id) && message.username === user.username
                ? { ...message, read_at: new Date().toISOString() }
                : message
            )
          );
        } else if (data.type === "typing" && data.username !== user.username) {
          setTypingUsername(data.is_typing ? data.username ?? null : null);
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
          if (data.is_typing) {
            typingTimeoutRef.current = setTimeout(() => setTypingUsername(null), 3000);
          }
        } else if (data.type === "error") {
          setErrorMessage(t("chat.sendError"));
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (typingSendTimeoutRef.current) clearTimeout(typingSendTimeoutRef.current);
      typingSentRef.current = false;
      if (wsRef.current) wsRef.current.close();
      wsRef.current = null;
    };
  }, [
    user,
    activeContact?.room_name,
    activeContact?.blocked_by_me,
    activeContact?.blocked_me,
    t,
  ]);

  const sendMessage = (e: FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setErrorMessage(t("chat.reconnecting"));
      return;
    }

    wsRef.current.send(JSON.stringify({ message: text }));
    updateTyping(false);
    setInputText("");
  };

  const updateTyping = (isTyping: boolean) => {
    const socket = wsRef.current;
    if (
      socket?.readyState === WebSocket.OPEN &&
      typingSentRef.current !== isTyping
    ) {
      typingSentRef.current = isTyping;
      socket.send(JSON.stringify({ type: "typing", is_typing: isTyping }));
    }
  };

  const toggleBlock = async () => {
    if (!activeContact) return;
    try {
      const path = `/api/chat/blocks/${activeContact.id}/`;
      const result = activeContact.blocked_by_me
        ? await apiDelete(path)
        : await apiPost(path);
      if (!result.ok) {
        setErrorMessage(t("chat.blockError"));
        return;
      }
      const blockedByMe = !activeContact.blocked_by_me;
      setContacts((previous) =>
        previous.map((contact) =>
          contact.id === activeContact.id
            ? { ...contact, blocked_by_me: blockedByMe }
            : contact
        )
      );
      setActiveContact((current) =>
        current?.id === activeContact.id
          ? { ...current, blocked_by_me: blockedByMe }
          : current
      );
      setErrorMessage(null);
    } catch {
      setErrorMessage(t("chat.connectionError"));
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

  const filteredContacts = contacts.filter((c) =>
    c.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <main className="w-full max-w-none p-2 sm:p-4">
      <div className="flex h-[calc(100dvh-11rem)] min-h-[32rem] overflow-hidden rounded-2xl bg-white shadow-xl shadow-brand-900/10 ring-1 ring-brand-100">
        
        {/* Colonne de gauche : Liste des discussions */}
        <aside
          className={`flex w-full min-h-0 flex-col border-r border-slate-100 bg-white sm:w-80 md:w-96 ${
            activeContact ? "hidden sm:flex" : "flex"
          }`}
        >
          <div className="border-b border-slate-100 p-4">
            <div className="flex items-center justify-between mb-3">
              <h1 className="text-xl font-bold text-brand-900">{t("chat.pageTitle")}</h1>
              <span className="text-xs font-semibold px-2.5 py-1 bg-brand-50 text-brand-700 rounded-full">
                {t("chat.onlineCount", { count: contacts.filter((c) => c.is_online).length })}
              </span>
            </div>
            <Link
              href="/search"
              className="mb-3 inline-flex w-full items-center justify-center rounded-xl bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-100"
            >
              {t("chat.findPeople")}
            </Link>
            <input
              type="text"
              aria-label={t("chat.searchConversations")}
              placeholder={t("chat.searchConversations")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl bg-slate-100 px-3.5 py-2 text-sm text-brand-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {errorMessage && (
              <p className="text-xs text-rose-500 mt-2">{errorMessage}</p>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-50">
            {filteredContacts.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-400">
                {contacts.length === 0
                  ? t("chat.noConversationStart")
                  : t("chat.noConversationSearch")}
              </div>
            ) : (
              filteredContacts.map((contact) => {
                const isSelected = activeContact?.id === contact.id;
                return (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => setActiveContact(contact)}
                    className={`w-full flex items-center gap-3 p-3.5 text-start transition hover:bg-slate-50 ${
                      isSelected ? "bg-brand-50/70" : ""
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
                          <span className="text-[11px] text-slate-400">
                            {formatChatTime(contact.last_message.time, locale, t("chat.timeUnavailable"), t("chat.justNow"))}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {contact.last_message
                          ? `${contact.last_message.is_me ? `${t("common.you")}: ` : ""}${contact.last_message.content}`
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

        {/* Colonne de droite : Fil de discussion */}
        <section
          className={`min-w-0 flex-1 flex-col bg-slate-50/40 ${
            activeContact ? "flex" : "hidden sm:flex"
          }`}
        >
          {activeContact ? (
            <>
              {/* En-tête de la discussion */}
              <header className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-100 shadow-sm">
                <div className="flex items-center gap-3">
                  {/* Bouton retour visible uniquement sur mobile */}
                  <button
                    type="button"
                    onClick={() => setActiveContact(null)}
                    aria-label={t("common.back")}
                    className="sm:hidden text-brand-700 font-semibold text-sm me-1"
                  >
                    ←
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
                  <div>
                    <Link
                      href={`/profile/${activeContact.id}`}
                      className="font-bold text-sm text-brand-900 leading-tight hover:underline"
                    >
                      {activeContact.display_name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {activeContact.blocked_by_me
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
                <button
                  type="button"
                  onClick={toggleBlock}
                  disabled={activeContact.blocked_me}
                  className="rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {activeContact.blocked_by_me ? t("chat.unblock") : t("chat.block")}
                </button>
              </header>

              {/* Messages défilants */}
              <div className="flex-1 overflow-y-auto p-6 space-y-3">
                {errorMessage && (
                  <p role="alert" className="text-sm text-rose-600">
                    {errorMessage}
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
                  messages.map((m) => {
                    const isMe = m.username === user.username;
                    return (
                      <div
                        key={m.id}
                        className={`flex items-end gap-2 ${isMe ? "justify-end" : "justify-start"}`}
                      >
                        {!isMe && (
                          <Avatar name={m.username} className="h-7 w-7 text-xs flex-shrink-0" />
                        )}
                        <div
                          className={`max-w-xs sm:max-w-md px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                            isMe
                              ? "bg-brand-500 text-white rounded-ee-xs shadow-md shadow-brand-500/10"
                              : "bg-white text-slate-800 rounded-es-xs shadow-sm border border-slate-100"
                          }`}
                        >
                          <p className="break-words">{m.message}</p>
                          {m.created_at && (
                            <span
                              className={`block text-[10px] mt-1 text-end ${
                                isMe ? "text-blue-100" : "text-slate-400"
                              }`}
                            >
                              {formatChatTime(m.created_at, locale, t("chat.timeUnavailable"), t("chat.justNow"))}{isMe && m.read_at ? ` · ${t("chat.seen")}` : ""}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                {typingUsername && (
                  <p className="text-xs text-slate-500">
                    {t("chat.typing", { username: typingUsername })}
                  </p>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Champ d'envoi */}
              {activeContact.blocked_by_me || activeContact.blocked_me ? null : (
                <form onSubmit={sendMessage} className="p-4 bg-white border-t border-slate-100 flex items-center gap-2">
                  <input
                    type="text"
                    value={inputText}
                    maxLength={2000}
                    onChange={(event) => {
                      setInputText(event.target.value);
                      const isTyping = Boolean(event.target.value.trim());
                      updateTyping(isTyping);
                      if (typingSendTimeoutRef.current) {
                        clearTimeout(typingSendTimeoutRef.current);
                      }
                      if (isTyping) {
                        typingSendTimeoutRef.current = setTimeout(
                          () => updateTyping(false),
                          800
                        );
                      }
                    }}
                    placeholder={t("chat.writeMessage")}
                    className="flex-1 rounded-full bg-slate-100 px-5 py-2.5 text-sm text-brand-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim() || !connected}
                    className="rounded-full bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand-500/25 transition hover:bg-brand-600 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {t("chat.send")}
                  </button>
                </form>
              )}
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <div className="mb-3 grid h-16 w-16 place-items-center rounded-full bg-brand-50 text-2xl text-brand-600">
                ✉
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
    </main>
  );
}
