"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpIcon, TrashIcon, XIcon } from "@/components/icons";
import { timeAgo } from "@/components/posts-feed/time-ago";
import { Avatar } from "@/components/ui";
import { apiDelete, apiPost } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { Page, Reel, ReelComment } from "./types";

export function ReelComments({
  reel,
  userId,
  onClose,
  onCountChange,
}: {
  reel: Reel;
  userId: number;
  onClose: () => void;
  onCountChange: (change: number) => void;
}) {
  const { t, locale } = useI18n();
  const [comments, setComments] = useState<ReelComment[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const url = `/api/reels/${reel.id}/comments/`;

  async function load(before?: number) {
    setLoading(true);
    const response = await fetch(before ? `${url}?before=${before}` : url, { cache: "no-store" }).catch(() => null);
    if (response?.ok) {
      const page = (await response.json()) as Page<ReelComment>;
      setComments((current) => {
        const known = new Set(current.map((comment) => comment.id));
        return [...current, ...page.results.filter((comment) => !known.has(comment.id))];
      });
      setNext(page.next);
    } else {
      setFailed(true);
    }
    setLoading(false);
  }

  useEffect(() => {
    void load();
    input.current?.focus({ preventScroll: true });
    // The sheet is mounted again for every reel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setFailed(false);
    const result = await apiPost<ReelComment>(url, { content: text }).catch(() => null);
    if (result?.ok && result.data) {
      const added = result.data;
      setComments((current) => [added, ...current]);
      setText("");
      onCountChange(1);
    } else {
      setFailed(true);
    }
    setSending(false);
  }

  async function remove(comment: ReelComment) {
    const result = await apiDelete(`/api/reels/comments/${comment.id}/`).catch(() => null);
    if (result?.ok) {
      setComments((current) => current.filter((item) => item.id !== comment.id));
      onCountChange(-1);
    } else {
      setFailed(true);
    }
  }

  return (
    <section
      role="dialog"
      aria-label={t("reels.comments")}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      className="reel-sheet absolute inset-x-0 bottom-0 z-20 flex h-[62%] flex-col rounded-t-3xl bg-white text-brand-900"
    >
      <header className="flex items-center justify-between px-5 pb-2 pt-4">
        <h2 className="text-base font-bold">{t("reels.comments")}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="grid h-8 w-8 place-items-center rounded-full bg-[var(--fill)] text-slate-600"
        >
          <XIcon className="h-4 w-4" />
        </button>
      </header>
      <ul className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-2">
        {!loading && !comments.length && !failed && (
          <li className="pt-8 text-center text-sm text-slate-500">{t("posts.noComments")}</li>
        )}
        {comments.map((comment) => (
          <li key={comment.id} className="flex items-start gap-3">
            <Avatar name={comment.user.username} src={comment.user.avatar} className="h-9 w-9 text-sm" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-slate-500">
                <Link href={`/profile/${comment.user.id}`} className="font-semibold text-brand-900">
                  {comment.user.username}
                </Link>{" "}
                · {timeAgo(comment.created_at, locale)}
              </p>
              <p dir="auto" className="break-words text-sm">
                {comment.content}
              </p>
            </div>
            {(comment.user.id === userId || reel.author.id === userId) && (
              <button
                type="button"
                onClick={() => void remove(comment)}
                aria-label={t("reels.deleteComment")}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:text-[var(--danger)]"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
        {next !== null && (
          <li>
            <button
              type="button"
              disabled={loading}
              onClick={() => void load(next)}
              className="text-sm font-semibold text-brand-600"
            >
              {t("reels.moreComments")}
            </button>
          </li>
        )}
      </ul>
      {failed && (
        <p role="alert" className="px-5 pt-2 text-sm text-[var(--danger)]">
          {t("settings.genericError")}
        </p>
      )}
      <form onSubmit={send} className="flex items-center gap-2 p-3">
        <input
          ref={input}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={500}
          dir="auto"
          aria-label={t("posts.writeComment")}
          placeholder={t("posts.writeComment")}
          className="min-w-0 flex-1 rounded-full bg-[var(--fill)] px-4 py-2.5 text-sm"
        />
        <button
          type="submit"
          disabled={!text.trim() || sending}
          aria-label={t("posts.sendComment")}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-600 text-white disabled:opacity-40"
        >
          <ArrowUpIcon />
        </button>
      </form>
    </section>
  );
}
