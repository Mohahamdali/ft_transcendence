"use client";

import { Fragment } from "react";
import { useI18n } from "@/lib/i18n";
import { MessageBubble } from "./message-bubble";
import type { ChatMessage, Contact } from "./types";
import type { useConversation } from "./use-conversation";

function dayLabel(date: Date, locale: string, t: (key: string) => string) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return t("chat.today");
  if (date.toDateString() === yesterday.toDateString()) return t("chat.yesterday");
  return date.toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

const day = (message?: ChatMessage) => (message ? new Date(message.sent_at).toDateString() : "");

export function MessageList({
  conversation,
  contact,
  user,
  avatars = false,
}: {
  conversation: ReturnType<typeof useConversation>;
  contact: Contact;
  user: { id: number; username: string };
  /** Show the sender's picture next to received messages. */
  avatars?: boolean;
}) {
  const { t, locale } = useI18n();
  const { messages, typingUsername } = conversation;

  return (
    <>
      {messages.map((message, index) => {
        const before = messages[index - 1];
        const after = messages[index + 1];
        const newDay = day(before) !== day(message);
        return (
          <Fragment key={message.id}>
            {newDay && (
              <p className="py-2 text-center text-xs font-semibold text-slate-500">
                {dayLabel(new Date(message.sent_at), locale, t)}
              </p>
            )}
            <MessageBubble
              message={message}
              user={user}
              avatar={avatars ? (contact.is_group ? message.avatar ?? null : contact.avatar) : undefined}
              grouped={after?.username === message.username && day(after) === day(message)}
              showName={contact.is_group && (newDay || before?.username !== message.username)}
              onReact={conversation.react}
              onReply={conversation.reply}
              onUnsend={conversation.unsend}
            />
          </Fragment>
        );
      })}
      {typingUsername && (
        <div className="flex items-center gap-2" role="status">
          <span className="typing-dots flex gap-1 rounded-full bg-[#e9e9eb] px-3.5 py-3" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="sr-only">{t("chat.typing", { username: typingUsername })}</span>
          {contact.is_group && <span className="text-xs text-slate-500">{typingUsername}</span>}
        </div>
      )}
    </>
  );
}
