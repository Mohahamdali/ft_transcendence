"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useI18n } from "@/lib/i18n";
import { useChatSocket, type ChatSocketEvent } from "@/lib/use-chat-socket";
import { parseChatMessage, type ChatMessage, type Contact, type Reaction } from "./types";

/** The open conversation: its messages, the text being written, and everything the socket reports. */
export function useConversation({
  contact,
  username,
  enabled = true,
  onMessage,
}: {
  contact: Contact | null;
  username?: string;
  enabled?: boolean;
  onMessage: (roomName: string, message: ChatMessage) => void;
}) {
  const { t } = useI18n();
  const roomName = contact?.room_name ?? null;
  const blocked = Boolean(contact && (contact.blocked_by_me || contact.blocked_me));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typingUsername, setTypingUsername] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingSendTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingKeepaliveRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const typingSentRef = useRef(false);

  const clearTypingTimers = () => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (typingSendTimeoutRef.current) clearTimeout(typingSendTimeoutRef.current);
    if (typingKeepaliveRef.current) clearInterval(typingKeepaliveRef.current);
    typingTimeoutRef.current = null;
    typingSendTimeoutRef.current = null;
    typingKeepaliveRef.current = null;
  };

  const change = (id: unknown, update: (message: ChatMessage) => ChatMessage) =>
    setMessages((current) => current.map((message) => (message.id === id ? update(message) : message)));

  const addMessage = (data: object) => {
    const message = parseChatMessage(data);
    if (!message || !roomName) return;
    setMessages((current) => (current.some((item) => item.id === message.id) ? current : [...current, message]));
    onMessage(roomName, message);
  };

  const handleEvent = (data: ChatSocketEvent) => {
    if (data.type === "opened") {
      typingSentRef.current = false;
      setError(null);
    } else if (data.type === "closed") {
      setError(t(data.code === 4401 || data.code === 4403 ? "chat.accessError" : "chat.reconnecting"));
    } else if (data.type === "malformed") {
      setError(t("chat.malformed"));
    } else if (data.type === "history" && Array.isArray(data.messages)) {
      setMessages(data.messages as ChatMessage[]);
    } else if (data.type === "message") {
      addMessage(data);
    } else if (data.type === "reactions") {
      change(data.id, (message) => ({ ...message, reactions: data.reactions as Reaction[] }));
    } else if (data.type === "unsent") {
      setReplyTo((current) => (current?.id === data.id ? null : current));
      setMessages((current) =>
        current.map((message) => {
          if (message.id === data.id) {
            return { ...message, message: "", deleted: true, attachment: null, audio_url: null, reply_to: null, reactions: [] };
          }
          if (message.reply_to && message.reply_to.id === data.id) {
            return { ...message, reply_to: { ...message.reply_to, kind: "deleted", content: "" } };
          }
          return message;
        }),
      );
    } else if (data.type === "read_receipt" && Array.isArray(data.message_ids)) {
      const ids = new Set(data.message_ids);
      setMessages((current) =>
        current.map((message) =>
          ids.has(message.id) && message.username === username
            ? { ...message, read_at: new Date().toISOString() }
            : message,
        ),
      );
    } else if (data.type === "typing" && data.username !== username) {
      setTypingUsername(data.is_typing === true ? String(data.username ?? "") || null : null);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (data.is_typing === true) {
        typingTimeoutRef.current = setTimeout(() => setTypingUsername(null), 3000);
      }
    } else if (data.type === "error") {
      setError(t("chat.sendError"));
    }
  };

  const { connected, send } = useChatSocket(roomName, Boolean(enabled && username && contact && !blocked), handleEvent);

  useEffect(() => {
    setMessages([]);
    setText("");
    setReplyTo(null);
    setError(null);
    setTypingUsername(null);
    typingSentRef.current = false;
    clearTypingTimers();
  }, [roomName, blocked]);

  useEffect(() => () => clearTypingTimers(), []);

  const lastMessageId = messages[messages.length - 1]?.id;
  useEffect(() => {
    // Scroll only the conversation, never the page around it.
    const list = messagesEndRef.current?.parentElement;
    list?.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
  }, [lastMessageId, typingUsername]);

  const updateTyping = (isTyping: boolean, force = false) => {
    if ((force || typingSentRef.current !== isTyping) && send({ type: "typing", is_typing: isTyping })) {
      typingSentRef.current = isTyping;
    }
  };

  const stopTyping = () => {
    updateTyping(false);
    clearTypingTimers();
  };

  const write = (value: string) => {
    setText(value);
    const isTyping = Boolean(value.trim());
    updateTyping(isTyping);
    if (typingSendTimeoutRef.current) clearTimeout(typingSendTimeoutRef.current);
    if (typingKeepaliveRef.current) clearInterval(typingKeepaliveRef.current);
    typingKeepaliveRef.current = null;
    if (isTyping) {
      typingKeepaliveRef.current = setInterval(() => updateTyping(true, true), 2000);
      typingSendTimeoutRef.current = setTimeout(() => {
        if (typingKeepaliveRef.current) clearInterval(typingKeepaliveRef.current);
        typingKeepaliveRef.current = null;
        updateTyping(false);
      }, 800);
    }
  };

  const reset = () => {
    stopTyping();
    setText("");
    setReplyTo(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (!message) return;
    if (send({ message, reply_to: replyTo?.id ?? null })) reset();
    else setError(t("chat.reconnecting"));
  };

  const act = (event: object) => {
    if (!send(event)) setError(t("chat.reconnecting"));
  };

  return {
    messages,
    connected,
    error,
    setError,
    typingUsername,
    messagesEndRef,
    stopTyping,
    react: (id: number, emoji: string) => act({ type: "react", id, emoji }),
    unsend: (id: number) => act({ type: "unsend", id }),
    reply: setReplyTo,
    composer: {
      connected,
      value: text,
      replyTo,
      onCancelReply: () => setReplyTo(null),
      onChange: write,
      onSubmit: submit,
      /** After a file or recording, which are sent over HTTP. */
      onSent: (message: ChatMessage) => {
        addMessage(message);
        reset();
      },
    },
  };
}
