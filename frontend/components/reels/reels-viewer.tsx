"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpIcon, PlusIcon } from "@/components/icons";
import { EmptyNote, Notice, PageLoading, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import { useI18n } from "@/lib/i18n";
import { ReelCard } from "./reel-card";
import type { Page, Reel } from "./types";

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

/** A column of full-height reels. With `startId`, that reel comes first and the feed follows. */
export function ReelsViewer({ startId }: { startId?: number }) {
  const { t } = useI18n();
  const { user, loading: userLoading } = useCurrentUser();
  const scroller = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const [mine, setMine] = useState(false);
  const [reels, setReels] = useState<Reel[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [missing, setMissing] = useState(false);
  const [index, setIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const userId = user?.id;

  const load = useCallback(
    async (before: number | null) => {
      if (userId === undefined) return;
      const current = ++request.current;
      setStatus("loading");
      const query = new URLSearchParams();
      if (before) query.set("before", String(before));
      if (mine) query.set("author", String(userId));
      try {
        const [first, page] = await Promise.all([
          before || !startId || mine ? null : getJson<Reel>(`/api/reels/${startId}/`).catch(() => null),
          getJson<Page<Reel>>(`/api/reels/?${query}`),
        ]);
        if (current !== request.current) return;
        if (!before) setMissing(Boolean(startId) && !mine && !first);
        setReels((shown) => {
          const kept = before ? shown : first ? [first] : [];
          return [...kept, ...page.results.filter((reel) => !kept.some((item) => item.id === reel.id))];
        });
        setNext(page.next);
        setStatus("ready");
      } catch {
        if (current === request.current) setStatus("failed");
      }
    },
    [userId, mine, startId],
  );

  useEffect(() => {
    setReels([]);
    setIndex(0);
    void load(null);
  }, [load]);

  useEffect(() => {
    if (status === "ready" && next !== null && index >= reels.length - 3) void load(next);
  }, [index, next, reels.length, status, load]);

  const move = useCallback(
    (step: number) => {
      const target = scroller.current?.children[index + step];
      target?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    },
    [index],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, dialog, [role=dialog]")) return;
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      move(event.key === "ArrowDown" ? 1 : -1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [move]);

  const change = useCallback((id: number, update: (reel: Reel) => Partial<Reel>) => {
    setReels((current) => current.map((reel) => (reel.id === id ? { ...reel, ...update(reel) } : reel)));
  }, []);

  if (userLoading) return <PageLoading label={t("common.loading")} />;
  if (!user) return <Notice feedback={{ type: "error", message: "settings.loginRequired" }} />;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t("navigation.reels")}</h1>
        <div className="flex gap-2">
          <button
            type="button"
            aria-pressed={mine}
            onClick={() => setMine(!mine)}
            className={`${secondaryButtonClass} aria-pressed:border-brand-600 aria-pressed:text-brand-600`}
          >
            {t("reels.mine")}
          </button>
          <Link href="/reels/new" className={`${primaryButtonClass} gap-1.5`}>
            <PlusIcon className="h-4 w-4" />
            {t("reels.create")}
          </Link>
        </div>
      </div>
      {missing && (
        <div className="mb-3">
          <Notice feedback={{ type: "error", message: "reels.notFound" }} />
        </div>
      )}
      {!reels.length && status === "loading" && <PageLoading label={t("common.loading")} />}
      {!reels.length && status === "ready" && <EmptyNote>{t(mine ? "reels.emptyMine" : "reels.empty")}</EmptyNote>}
      {status === "failed" && (
        <div className="mb-3 space-y-3">
          <Notice feedback={{ type: "error", message: "settings.genericError" }} />
          <button type="button" onClick={() => void load(reels.length ? next : null)} className={secondaryButtonClass}>
            {t("common.retry")}
          </button>
        </div>
      )}
      {reels.length > 0 && (
        <div className="relative">
          <div
            ref={scroller}
            onScroll={(event) => {
              const element = event.currentTarget;
              setIndex(Math.min(reels.length - 1, Math.round(element.scrollTop / element.clientHeight)));
            }}
            className="reel-scroller h-[calc(100dvh-13.5rem)] min-h-96 snap-y snap-mandatory overflow-y-auto overscroll-contain lg:h-[calc(100dvh-10rem)]"
          >
            {reels.map((reel, position) => (
              <div key={reel.id} className="h-full snap-start snap-always">
                <ReelCard
                  reel={reel}
                  active={position === index}
                  near={Math.abs(position - index) <= 1}
                  muted={muted}
                  userId={user.id}
                  onMutedChange={setMuted}
                  onChange={change}
                  onDeleted={(id) => {
                    setReels((current) => current.filter((item) => item.id !== id));
                    setIndex((current) => Math.max(0, Math.min(current, reels.length - 2)));
                  }}
                />
              </div>
            ))}
          </div>
          <div className="absolute end-0 top-1/2 hidden -translate-y-1/2 flex-col gap-3 sm:flex">
            {[-1, 1].map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => move(step)}
                disabled={!reels[index + step]}
                aria-label={t(step < 0 ? "reels.previous" : "reels.next")}
                className="grid h-12 w-12 place-items-center rounded-full bg-white shadow-[var(--card-shadow)] transition hover:bg-[var(--fill)] disabled:opacity-40"
              >
                <ArrowUpIcon className={`h-5 w-5 ${step > 0 ? "rotate-180" : ""}`} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
