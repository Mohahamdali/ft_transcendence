"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import FriendCard from "@/components/friends/FriendCard";
import { useFriends } from "@/components/friends/FriendsProvider";
import type { Person } from "@/components/friends/types";
import { EmptyNote, PageLoading, primaryButtonClass } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

type Item = { person: Person; requestId?: number };

const PAGE_SIZE = 4;

function Section({
  id,
  slug,
  title,
  count,
  empty,
  mode,
  items,
}: {
  id: string;
  slug: string;
  title: ReactNode;
  count?: number;
  empty: string;
  mode: "invitation" | "suggestion" | "friend" | "sent";
  items: Item[];
}) {
  const [pageIndex, setPageIndex] = useState(0);
  const { t } = useI18n();

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = pageIndex >= totalPages ? 0 : pageIndex;

  const pages = useMemo(() => {
    const result: Item[][] = [];
    for (let i = 0; i < items.length; i += PAGE_SIZE) {
      result.push(items.slice(i, i + PAGE_SIZE));
    }
    return result;
  }, [items]);

  const handleNext = () => {
    if (totalPages <= 1) return;
    setPageIndex((prev) => (prev + 1 >= totalPages ? 0 : prev + 1));
  };

  const handlePrev = () => {
    if (totalPages <= 1) return;
    setPageIndex((prev) => (prev - 1 < 0 ? totalPages - 1 : prev - 1));
  };

  return (
    <section id={id} className="scroll-mt-24">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-brand-900">
          {title}
          {count !== undefined && (
            <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-600">
              {count}
            </span>
          )}
        </h2>
        <Link
          href={`/friends/${slug}`}
          className="text-sm font-semibold text-brand-600 transition hover:text-brand-700 hover:underline"
        >
          {t("friends.viewAll")}
        </Link>
      </div>

      {items.length ? (
        <div className="flex items-center gap-3">
          {items.length > PAGE_SIZE && (
            <button
              type="button"
              onClick={handlePrev}
              aria-label={t("friends.previousIn", { title: typeof title === "string" ? title : id })}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-brand-900 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-5 w-5 rtl:rotate-180"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          )}
          <div className="flex-1 overflow-hidden">
            <div
              className="flex transition-transform duration-700 ease-in-out"
              style={{ transform: `translateX(-${safePage * 100}%)` }}
            >
              {pages.map((pageItems, idx) => (
                <div
                  key={idx}
                  className="grid w-full shrink-0 grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
                >
                  {pageItems.map((item) => (
                    <FriendCard
                      key={`${mode}-${item.requestId ?? item.person.id}`}
                      person={item.person}
                      mode={mode}
                      requestId={item.requestId}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>

          {items.length > PAGE_SIZE && (
            <button
              type="button"
              onClick={handleNext}
              aria-label={t("friends.nextIn", { title: typeof title === "string" ? title : id })}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-brand-900 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-5 w-5 rtl:rotate-180"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          )}
        </div>
      ) : (
        <EmptyNote>{empty}</EmptyNote>
      )}
    </section>
  );
}

export default function FriendsPage() {
  const { users, friends, invitations, sentRequests, sentIds, dismissedIds, loading, error } = useFriends();
  const { t } = useI18n();

  const suggestions = useMemo(
    () =>
      users.filter(
        (u) =>
          !friends.some((f) => f.id === u.id) &&
          !invitations.some((i) => i.person.id === u.id) &&
          !sentIds.includes(u.id) &&
          !dismissedIds.includes(u.id),
      ),
    [users, friends, invitations, sentIds, dismissedIds],
  );

  if (loading) return <PageLoading label={t("friends.loading")} />;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 px-4 py-5 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-brand-900">{t("navigation.friends")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("friends.manage")}</p>
        </div>
        <Link href="/chat" className={primaryButtonClass}>
          {t("friends.openChat")}
        </Link>
      </header>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          {error}
        </p>
      )}

      <Section
        id="invitations"
        slug="invitations"
        title={t("friends.invitations")}
        count={invitations.length}
        empty={t("friends.noInvitations")}
        mode="invitation"
        items={invitations}
      />
      <Section
        id="sent-requests"
        slug="sent"
        title={t("friends.sentRequests")}
        count={sentRequests.length}
        empty={t("friends.noSentRequests")}
        mode="sent"
        items={sentRequests}
      />
      <Section
        id="suggestions"
        slug="suggestions"
        title={t("friends.suggestions")}
        empty={t("friends.noSuggestions")}
        mode="suggestion"
        items={suggestions.map((person) => ({ person }))}
      />
      <Section
        id="all-friends"
        slug="all"
        title={t("friends.allFriends")}
        count={friends.length}
        empty={t("friends.noFriends")}
        mode="friend"
        items={friends.map((person) => ({ person }))}
      />
    </div>
  );
}
