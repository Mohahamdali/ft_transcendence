"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  EyeIcon,
  HeartIcon,
  MessageCircleIcon,
  PlayIcon,
  ShareIcon,
  SoundOffIcon,
  SoundOnIcon,
  TrashIcon,
} from "@/components/icons";
import { timeAgo } from "@/components/posts-feed/time-ago";
import { Avatar } from "@/components/ui";
import { apiDelete, apiPost } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { ReelComments } from "./reel-comments";
import type { Reel } from "./types";

function Action({
  label,
  text,
  onClick,
  pressed,
  children,
}: {
  label: string;
  text?: string;
  onClick: () => void;
  pressed?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className="group flex flex-col items-center gap-1 text-xs font-semibold text-white"
    >
      <span className="grid h-11 w-11 place-items-center rounded-full bg-black/35 backdrop-blur-md transition group-hover:bg-black/55 group-active:scale-90">
        {children}
      </span>
      {text !== undefined && <span className="[text-shadow:0_1px_3px_rgb(0_0_0/0.7)]">{text}</span>}
    </button>
  );
}

export function ReelCard({
  reel,
  active,
  near,
  muted,
  userId,
  onMutedChange,
  onChange,
  onDeleted,
}: {
  reel: Reel;
  active: boolean;
  near: boolean;
  muted: boolean;
  userId: number;
  onMutedChange: (muted: boolean) => void;
  onChange: (id: number, change: (reel: Reel) => Partial<Reel>) => void;
  onDeleted: (id: number) => void;
}) {
  const { t, locale } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const liking = useRef(false);
  const [paused, setPaused] = useState(true);
  const [comments, setComments] = useState(false);
  const [hearts, setHearts] = useState<number[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const count = (value: number) => new Intl.NumberFormat(locale, { notation: "compact" }).format(value);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (!active) {
      element.pause();
      element.currentTime = 0;
      setComments(false);
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    element.play().catch(() => {
      // Browsers refuse sound before the first click on the page.
      onMutedChange(true);
      element.muted = true;
      element.play().catch(() => {});
    });
  }, [active, onMutedChange]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(async () => {
      const result = await apiPost<{ views_count: number }>(`/api/reels/${reel.id}/view/`).catch(() => null);
      const views = result?.ok ? result.data?.views_count : undefined;
      if (views !== undefined) onChange(reel.id, () => ({ views_count: views }));
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [active, reel.id, onChange]);

  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(null), 2200);
    return () => window.clearTimeout(timer);
  }, [note]);

  function togglePlay() {
    const element = video.current;
    if (!element) return;
    if (element.paused) element.play().catch(() => {});
    else element.pause();
  }

  async function setLiked(liked: boolean) {
    if (liking.current || liked === reel.liked) return;
    liking.current = true;
    onChange(reel.id, (current) => ({ liked, likes_count: current.likes_count + (liked ? 1 : -1) }));
    const url = `/api/reels/${reel.id}/like/`;
    const result = await (liked ? apiPost(url) : apiDelete(url)).catch(() => null);
    if (result?.ok && result.data) {
      onChange(reel.id, () => result.data as Partial<Reel>);
    } else {
      onChange(reel.id, () => ({ liked: reel.liked, likes_count: reel.likes_count }));
      setNote("settings.genericError");
    }
    liking.current = false;
  }

  function likeWithHeart() {
    const id = Date.now();
    setHearts((current) => [...current, id]);
    window.setTimeout(() => setHearts((current) => current.filter((heart) => heart !== id)), 900);
    void setLiked(true);
  }

  async function share() {
    const url = `${window.location.origin}/reels/${reel.id}`;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ url });
      } else {
        await navigator.clipboard.writeText(url);
        setNote("reels.linkCopied");
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") setNote("settings.genericError");
    }
  }

  async function remove() {
    if (!window.confirm(t("reels.confirmDelete"))) return;
    const result = await apiDelete(`/api/reels/${reel.id}/`).catch(() => null);
    if (result?.ok) onDeleted(reel.id);
    else setNote("settings.genericError");
  }

  return (
    <article
      aria-label={t("reels.by", { username: reel.author.username })}
      className="relative mx-auto h-full max-w-full overflow-hidden rounded-3xl bg-[#101014] text-white shadow-xl aspect-[9/16]"
    >
      <video
        ref={video}
        src={reel.video}
        preload={near ? "auto" : "none"}
        loop
        playsInline
        muted={muted}
        aria-label={reel.caption || t("reels.by", { username: reel.author.username })}
        onClick={togglePlay}
        onDoubleClick={likeWithHeart}
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
        onError={() => near && setNote("reels.playError")}
        onTimeUpdate={(event) => {
          const { currentTime, duration } = event.currentTarget;
          if (bar.current && duration) bar.current.style.transform = `scaleX(${currentTime / duration})`;
        }}
        className="h-full w-full cursor-pointer object-contain"
      />

      {paused && active && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={t("reels.play")}
          className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/45 backdrop-blur-md"
        >
          <PlayIcon className="h-8 w-8" />
        </button>
      )}
      {hearts.map((heart) => (
        <span key={heart} aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
          <HeartIcon className="reel-heart h-32 w-32 fill-rose-500 text-rose-500" />
        </span>
      ))}

      <div className="absolute end-3 top-3 z-10">
        <Action label={t(muted ? "reels.unmute" : "reels.mute")} onClick={() => onMutedChange(!muted)}>
          {muted ? <SoundOffIcon /> : <SoundOnIcon />}
        </Action>
      </div>

      <div className="absolute bottom-5 end-3 z-10 flex flex-col items-center gap-3.5">
        <Action
          label={t("reels.like")}
          text={count(reel.likes_count)}
          pressed={reel.liked}
          onClick={() => void setLiked(!reel.liked)}
        >
          <HeartIcon className={`h-6 w-6 ${reel.liked ? "fill-rose-500 text-rose-500" : ""}`} />
        </Action>
        <Action label={t("reels.comments")} text={count(reel.comments_count)} onClick={() => setComments(true)}>
          <MessageCircleIcon className="h-6 w-6" />
        </Action>
        <Action label={t("reels.share")} onClick={() => void share()}>
          <ShareIcon className="h-5 w-5" />
        </Action>
        {reel.author.id === userId && (
          <Action label={t("common.delete")} onClick={() => void remove()}>
            <TrashIcon className="h-5 w-5" />
          </Action>
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent pb-5 pe-20 ps-4 pt-20">
        <Link href={`/profile/${reel.author.id}`} className="pointer-events-auto inline-flex items-center gap-2.5">
          <Avatar name={reel.author.username} src={reel.author.avatar} className="h-9 w-9 text-sm ring-2" />
          <span className="text-sm font-bold">{reel.author.username}</span>
        </Link>
        {reel.caption && (
          <p dir="auto" className="mt-2 line-clamp-3 break-words text-sm">
            {reel.caption}
          </p>
        )}
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-white/80">
          <EyeIcon className="h-4 w-4" />
          {t("reels.views", { count: reel.views_count })} · {timeAgo(reel.created_at, locale)}
        </p>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
        <div ref={bar} className="h-full origin-left scale-x-0 bg-white rtl:origin-right" />
      </div>

      {comments && (
        <ReelComments
          reel={reel}
          userId={userId}
          onClose={() => setComments(false)}
          onCountChange={(change) =>
            onChange(reel.id, (current) => ({ comments_count: current.comments_count + change }))
          }
        />
      )}
      <p
        role="status"
        className={note ? "absolute inset-x-0 top-5 z-30 mx-auto w-fit rounded-full bg-black/75 px-4 py-2 text-sm font-medium" : "sr-only"}
      >
        {note && t(note)}
      </p>
    </article>
  );
}
