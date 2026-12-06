"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Avatar } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";

type Contact = {
  id: number;
  username: string;
  display_name: string;
  avatar: string | null;
  is_online: boolean;
  room_name: string;
  last_message: {
    content: string;
    time: string;
    is_me: boolean;
  } | null;
  blocked_by_me: boolean;
  blocked_me: boolean;
  unread_count: number;
};

type ChatMessage = {
  id: number;
  username: string;
  message: string;
  created_at?: string;
};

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
  const [open, setOpen] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [activeContact, setActiveContact] = useState<Contact | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [search, setSearch] = useState("");
  const [messageText, setMessageText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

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
        if (!response.ok) throw new Error("Unable to load conversations.");
        const data: Contact[] = await response.json();
        if (active) {
          setContacts(data);
          setActiveContact((current) =>
            current ? data.find((contact) => contact.id === current.id) ?? current : null,
          );
          setError(null);
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Unable to load conversations.");
        }
      }
    };

    void loadContacts();
    const interval = window.setInterval(loadContacts, 15000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setActiveContact(null);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  useEffect(() => {
    if (!open || !user || !activeContact) return;
    setMessages([]);
    setConnected(false);
    if (activeContact.blocked_by_me || activeContact.blocked_me) return;

    let disposed = false;
    let heartbeat: number | null = null;
    let retryTimer: number | null = null;
    let retryDelay = 1000;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const socket = new WebSocket(
        `${protocol}//${window.location.host}/ws/chat/${activeContact.room_name}/`,
      );
      wsRef.current = socket;

      socket.onopen = () => {
        if (disposed) return;
        retryDelay = 1000;
        setConnected(true);
        setError(null);
        heartbeat = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "heartbeat" }));
          }
        }, 25000);
      };

      socket.onmessage = (event) => {
        if (disposed || wsRef.current !== socket) return;
        let data: {
          type?: string;
          messages?: ChatMessage[];
          id?: number;
          username?: string;
          message?: string;
          created_at?: string;
        };
        try {
          data = JSON.parse(event.data);
        } catch {
          setError("The server sent an unreadable message.");
          return;
        }
        if (data.type === "history" && Array.isArray(data.messages)) {
          setMessages(data.messages);
        } else if (data.type === "message" && data.id !== undefined && data.username) {
          const nextMessage: ChatMessage = {
            id: data.id,
            username: data.username,
            message: data.message ?? "",
            created_at: data.created_at,
          };
          setMessages((current) =>
            current.some((message) => message.id === nextMessage.id)
              ? current
              : [...current, nextMessage],
          );
          setContacts((current) =>
            current.map((contact) =>
              contact.id === activeContact.id
                ? {
                    ...contact,
                    last_message: {
                      content: nextMessage.message,
                      time: data.created_at ?? "Just now",
                      is_me: data.username === user.username,
                    },
                  }
                : contact,
            ),
          );
        } else if (data.type === "error") {
          setError(data.message ?? "The message could not be sent.");
        }
      };

      socket.onclose = (event) => {
        if (heartbeat) window.clearInterval(heartbeat);
        if (disposed || wsRef.current !== socket) return;
        wsRef.current = null;
        setConnected(false);
        if (event.code === 4401 || event.code === 4403) {
          setError("You do not have access to this conversation.");
          return;
        }
        setError("Connection interrupted. Reconnecting…");
        retryTimer = window.setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 15000);
      };

      socket.onerror = () => {
        if (!disposed) setConnected(false);
      };
    };

    connect();
    return () => {
      disposed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      if (heartbeat) window.clearInterval(heartbeat);
      if (wsRef.current) wsRef.current.close();
      wsRef.current = null;
    };
  }, [
    open,
    user?.id,
    activeContact?.room_name,
    activeContact?.blocked_by_me,
    activeContact?.blocked_me,
  ]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function closePanel() {
    setOpen(false);
    setActiveContact(null);
    setMessages([]);
    setSearch("");
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = messageText.trim();
    if (!text) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setError("Messenger is reconnecting. Please try again.");
      return;
    }
    wsRef.current.send(JSON.stringify({ message: text }));
    setMessageText("");
  }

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
        aria-label="Messages"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={`relative inline-flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold transition hover:bg-brand-50 sm:px-3 ${
          open ? "bg-brand-50 text-brand-700" : "text-slate-600"
        }`}
      >
        <MessagesIcon />
        <span className="hidden lg:inline">Messages</span>
        {contacts.some((contact) => contact.unread_count > 0) && (
          <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
        )}
      </button>

      {open && (
        <div className="fixed inset-x-2 bottom-3 top-[4.5rem] z-50 flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:right-6 sm:top-[4.75rem] sm:h-[80vh] sm:max-h-[42rem] sm:w-[25rem]">
          <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              {activeContact && (
                <button
                  type="button"
                  onClick={() => setActiveContact(null)}
                  aria-label="Back to conversations"
                  className="rounded-lg px-2 py-1 text-slate-500 transition hover:bg-slate-100"
                >
                  ←
                </button>
              )}
              {activeContact ? (
                <Link
                  href={`/profile/${activeContact.id}`}
                  onClick={closePanel}
                  className="flex min-w-0 items-center gap-2"
                >
                  <Avatar name={activeContact.display_name} src={activeContact.avatar} className="h-9 w-9 text-xs" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-brand-900">
                      {activeContact.display_name}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {activeContact.is_online ? "Online" : "Messenger"}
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
              aria-label="Close Messenger"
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
                    Messaging is unavailable for this conversation.
                  </p>
                ) : messages.length ? (
                  messages.map((message) => {
                    const mine = message.username === user?.username;
                    return (
                      <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${
                            mine
                              ? "rounded-br-md bg-brand-600 text-white"
                              : "rounded-bl-md bg-white text-slate-800 shadow-sm"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{message.message}</p>
                          {message.created_at && (
                            <time className={`mt-1 block text-[10px] ${mine ? "text-white/70" : "text-slate-400"}`}>
                              {new Date(message.created_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </time>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="py-8 text-center text-sm text-slate-500">
                    {connected ? "Start the conversation." : "Connecting to conversation…"}
                  </p>
                )}
                {error && <p role="alert" className="text-center text-xs text-rose-600">{error}</p>}
                <div ref={messagesEndRef} />
              </div>
              <form onSubmit={sendMessage} className="flex gap-2 border-t border-slate-100 p-3">
                <input
                  value={messageText}
                  onChange={(event) => setMessageText(event.target.value)}
                  disabled={!connected || activeContact.blocked_by_me || activeContact.blocked_me}
                  aria-label="Write a message"
                  placeholder="Write a message…"
                  className="min-w-0 flex-1 rounded-full bg-slate-100 px-4 py-2.5 text-sm outline-none transition focus:ring-2 focus:ring-brand-500/25 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!connected || !messageText.trim()}
                  className="rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Send
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="border-b border-slate-100 p-3">
                <label htmlFor="conversation-search" className="sr-only">Search conversations</label>
                <input
                  id="conversation-search"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search conversations"
                  className="w-full rounded-full bg-slate-100 px-4 py-2.5 text-sm outline-none transition focus:ring-2 focus:ring-brand-500/25"
                />
              </div>
              {error && <p role="alert" className="px-4 pt-3 text-xs text-rose-600">{error}</p>}
              <div className="flex-1 overflow-y-auto">
                {filteredContacts.length ? (
                  filteredContacts.map((contact) => (
                    <button
                      key={contact.id}
                      type="button"
                      onClick={() => {
                        setError(null);
                        setActiveContact(contact);
                      }}
                      className="flex w-full items-center gap-3 border-b border-slate-50 px-4 py-3 text-left transition hover:bg-slate-50"
                    >
                      <span className="relative shrink-0">
                        <Avatar name={contact.display_name} src={contact.avatar} className="h-12 w-12 text-sm" />
                        {contact.is_online && (
                          <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-brand-900">
                            {contact.display_name}
                          </span>
                          {contact.last_message && (
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {contact.last_message.time}
                            </span>
                          )}
                        </span>
                        <span className="mt-1 block truncate text-xs text-slate-500">
                          {contact.last_message
                            ? `${contact.last_message.is_me ? "You: " : ""}${contact.last_message.content}`
                            : "Start a conversation"}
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
                      ? "No conversations match your search."
                      : "No conversations yet. Find people to start one."}
                  </p>
                )}
              </div>
              <Link
                href="/chat"
                onClick={closePanel}
                className="border-t border-slate-100 px-4 py-3 text-center text-sm font-semibold text-brand-700 transition hover:bg-brand-50"
              >
                Open full Messenger
              </Link>
            </>
          )}
        </div>
      )}
    </>
  );
}
