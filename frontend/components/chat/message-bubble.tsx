"use client";

import { useEffect, useRef, useState } from "react";
import { FileTextIcon, MoreIcon, ReplyIcon, TrashIcon } from "@/components/icons";
import { GameCard } from "@/components/games/game-card";
import { Lightbox } from "@/components/posts-feed/lightbox";
import { Avatar } from "@/components/ui";
import { formatChatTime } from "@/lib/chat-time";
import { useI18n } from "@/lib/i18n";
import { REACTIONS, describeMessage, formatFileSize, type ChatAttachment, type ChatMessage } from "./types";
import { VoiceMessage } from "./voice-message";

/** Web addresses become links; everything else stays plain text. */
function MessageText({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s<>"]+)/).map((part, index) =>
    index % 2 ? (
      <a key={index} href={part} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">
        {part}
      </a>
    ) : (
      part
    ),
  );
}

function AttachmentView({ file, mine }: { file: ChatAttachment; mine: boolean }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);

  if (file.kind === "image") {
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} className="block overflow-hidden rounded-2xl">
          <img src={file.url} alt={file.name} className="h-56 w-64 max-w-full bg-slate-100 object-cover transition hover:opacity-90" />
        </button>
        {open && (
          <Lightbox
            images={[{ id: 0, file_name: file.name, file_type: "image/jpeg", file_size: file.size, url: file.url }]}
            index={0}
            onIndexChange={() => {}}
            onClose={() => setOpen(false)}
          />
        )}
      </>
    );
  }
  if (file.kind === "video") {
    return <video src={file.url} controls preload="metadata" aria-label={file.name || t("chat.video")} className="h-56 w-72 max-w-full rounded-2xl bg-black" />;
  }
  return (
    <a
      href={file.url}
      download={file.name}
      className={`flex w-64 max-w-full items-center gap-3 rounded-2xl p-2.5 transition ${
        mine ? "bg-white/15 hover:bg-white/25" : "bg-white hover:bg-white/70"
      }`}
    >
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${mine ? "bg-white/20" : "bg-brand-100 text-brand-600"}`}>
        <FileTextIcon />
      </span>
      <span className="min-w-0">
        <bdi className="block truncate text-sm font-semibold">{file.name}</bdi>
        <span className={`text-xs ${mine ? "text-white/85" : "text-slate-500"}`}>{formatFileSize(file.size, locale)}</span>
      </span>
    </a>
  );
}

export function MessageBubble({
  message,
  user,
  avatar,
  grouped = false,
  showName = false,
  onReact,
  onReply,
  onUnsend,
}: {
  message: ChatMessage;
  user: { id: number; username: string };
  /** Pass a value (or null for initials) to show the sender's picture. */
  avatar?: string | null;
  /** True when the next message comes from the same person. */
  grouped?: boolean;
  /** Show who wrote it, for chats with several people. */
  showName?: boolean;
  onReact: (id: number, emoji: string) => void;
  onReply: (message: ChatMessage) => void;
  onUnsend: (id: number) => void;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const mine = message.username === user.username;
  const myReaction = message.reactions.find((item) => item.username === user.username)?.emoji;
  const media = message.attachment && message.attachment.kind !== "file";

  useEffect(() => {
    if (!open) return;
    setConfirming(false);
    rootRef.current?.scrollIntoView({ block: "nearest" });
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const done = (action: () => void) => () => {
    action();
    setOpen(false);
  };

  const time = (
    <time dateTime={message.sent_at}>
      {formatChatTime(message.sent_at, locale, t("chat.timeUnavailable"), t("chat.justNow"))}
      {mine && message.read_at ? ` · ${t("chat.seen")}` : ""}
    </time>
  );

  let content;
  if (message.deleted) {
    content = (
      <p className="rounded-[1.25rem] border border-slate-200 px-3.5 py-2 text-sm italic text-slate-500">{t("chat.deleted")}</p>
    );
  } else if (message.game) {
    content = (
      <div className="w-72 max-w-full">
        <GameCard game={message.game} userId={user.id} />
        <p className="mt-1 px-1 text-end text-[11px] text-slate-500">{time}</p>
      </div>
    );
  } else {
    content = (
      <div
        className={`min-w-0 max-w-full rounded-[1.25rem] text-[15px] leading-snug ${media ? "p-1" : "px-3.5 py-2"} ${
          mine ? "bg-brand-600 text-white" : "bg-[#e9e9eb] text-brand-900"
        } ${grouped ? "" : mine ? "rounded-ee-md" : "rounded-es-md"}`}
      >
        {showName && !mine && (
          <p className={`mb-0.5 text-xs font-semibold text-brand-700 ${media ? "px-2.5 pt-1" : ""}`}>{message.username}</p>
        )}
        {message.reply_to && (
          <div className={`mb-1.5 rounded-xl border-s-[3px] px-2.5 py-1.5 text-[13px] ${mine ? "border-white/70 bg-white/15" : "border-brand-600 bg-white/70"}`}>
            <p className="font-semibold">{message.reply_to.username === user.username ? t("common.you") : message.reply_to.username}</p>
            <p className="line-clamp-2 [overflow-wrap:anywhere]" dir="auto">
              {describeMessage(message.reply_to.kind, message.reply_to.content, t)}
            </p>
          </div>
        )}
        {message.audio_url && <VoiceMessage url={message.audio_url} duration={message.audio_duration ?? 1} mine={mine} />}
        {message.attachment && <AttachmentView file={message.attachment} mine={mine} />}
        {message.message && (
          <p className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${message.attachment ? "mt-1.5" : ""} ${media ? "px-2.5" : ""}`} dir="auto">
            <MessageText text={message.message} />
          </p>
        )}
        <p className={`mt-0.5 text-end text-[11px] ${media ? "px-2.5 pb-1" : ""} ${mine ? "text-white/85" : "text-slate-500"}`}>{time}</p>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
      className={`group flex items-end gap-2 ${mine ? "justify-end" : "justify-start"} ${grouped ? "!mb-0.5" : ""}`}
    >
      {!mine && avatar !== undefined && (
        <span className="w-7 shrink-0">
          {!grouped && <Avatar name={message.username} src={avatar} className="h-7 w-7 text-xs !ring-0" />}
        </span>
      )}
      <div className={`flex min-w-0 max-w-[85%] flex-col sm:max-w-md ${mine ? "items-end" : "items-start"}`}>
        <div className={`flex max-w-full items-center gap-1 ${mine ? "flex-row-reverse" : ""}`}>
          {content}
          {!message.deleted && (
            <button
              type="button"
              onClick={() => setOpen((current) => !current)}
              aria-label={t("chat.actions")}
              aria-expanded={open}
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-black/5 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-60 ${
                open ? "opacity-100" : "opacity-0"
              }`}
            >
              <MoreIcon />
            </button>
          )}
        </div>

        {message.reactions.length > 0 && (
          <div className="relative -mt-1.5 flex flex-wrap gap-1 px-2">
            {REACTIONS.filter((emoji) => message.reactions.some((item) => item.emoji === emoji)).map((emoji) => {
              const names = message.reactions.filter((item) => item.emoji === emoji).map((item) => item.username);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onReact(message.id, emoji)}
                  title={names.join(", ")}
                  aria-label={`${emoji} ${names.join(", ")}`}
                  aria-pressed={myReaction === emoji}
                  className={`flex h-6 items-center gap-1 rounded-full px-2 text-xs font-semibold shadow-sm ring-2 ring-white ${
                    myReaction === emoji ? "bg-brand-100 text-brand-700" : "bg-white text-slate-600"
                  }`}
                >
                  {emoji}
                  {names.length > 1 && <span className="tabular-nums">{names.length}</span>}
                </button>
              );
            })}
          </div>
        )}

        {open && !message.deleted && (
          <div className="rise my-1.5 max-w-full rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-black/5">
            <div className="flex">
              {REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={done(() => onReact(message.id, emoji))}
                  aria-label={t("chat.react", { emoji })}
                  aria-pressed={myReaction === emoji}
                  className={`grid h-10 w-10 place-items-center rounded-full text-xl transition hover:scale-110 hover:bg-[var(--fill)] ${
                    myReaction === emoji ? "bg-brand-100" : ""
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
            <div className="mt-1 flex gap-1 border-t border-slate-100 pt-1 text-sm font-medium">
              <button type="button" onClick={done(() => onReply(message))} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 hover:bg-[var(--fill)]">
                <ReplyIcon className="h-4 w-4 rtl:-scale-x-100" />
                {t("chat.reply")}
              </button>
              {mine && !message.game && (
                <button
                  type="button"
                  onClick={confirming ? done(() => onUnsend(message.id)) : () => setConfirming(true)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-rose-600 hover:bg-rose-50"
                >
                  <TrashIcon className="h-4 w-4" />
                  {t(confirming ? "chat.unsendConfirm" : "chat.unsend")}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
