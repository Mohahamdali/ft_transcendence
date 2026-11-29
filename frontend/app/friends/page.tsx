"use client";

import Link from "next/link";
import { useMemo, useRef, type ReactNode } from "react";
import FriendCard from "@/components/friends/FriendCard";
import { useFriends } from "@/components/friends/FriendsProvider";
import type { Person } from "@/components/friends/types";
import { EmptyNote, PageLoading, primaryButtonClass } from "@/components/ui";

type Item = { person: Person; requestId?: number };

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
  const rowRef = useRef<HTMLDivElement | null>(null);

  const handleNext = () => {
    const el = rowRef.current;
    if (!el) return;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
    if (atEnd) {
      el.scrollTo({ left: 0, behavior: "smooth" });
    } else {
      el.scrollBy({ left: Math.max(el.clientWidth * 0.8, 240), behavior: "smooth" });
    }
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
          Voir tout
        </Link>
      </div>

      {items.length ? (
        <div className="relative">
          <div
            ref={rowRef}
            className="flex gap-4 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {items.map((item) => (
              <div
                key={`${mode}-${item.requestId ?? item.person.id}`}
                className="w-[calc(50%-0.5rem)] shrink-0 sm:w-[calc(33.333%-0.667rem)] lg:w-[calc(25%-0.75rem)] xl:w-[calc(20%-0.8rem)]"
              >
                <FriendCard
                  person={item.person}
                  mode={mode}
                  requestId={item.requestId}
                />
              </div>
            ))}
          </div>

          {items.length > 1 && (
            <button
              type="button"
              onClick={handleNext}
              aria-label={`Voir plus dans ${typeof title === "string" ? title : id}`}
              className="absolute right-1 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-brand-900 shadow-md backdrop-blur transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-5 w-5"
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

  if (loading) return <PageLoading label="Chargement de vos amis..." />;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 px-4 py-5 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-brand-900">Friends</h1>
          <p className="mt-1 text-sm text-slate-500">Gérez vos amis et vos invitations</p>
        </div>
        <Link href="/chat" className={primaryButtonClass}>
          Ouvrir le chat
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
        title="Invitations"
        count={invitations.length}
        empty="Aucune invitation en attente."
        mode="invitation"
        items={invitations}
      />
      <Section
        id="sent-requests"
        slug="sent"
        title="Demandes envoyées"
        count={sentRequests.length}
        empty="Aucune demande envoyée en attente."
        mode="sent"
        items={sentRequests}
      />
      <Section
        id="suggestions"
        slug="suggestions"
        title="Suggestions"
        empty="Aucune suggestion disponible."
        mode="suggestion"
        items={suggestions.map((person) => ({ person }))}
      />
      <Section
        id="all-friends"
        slug="all"
        title="Tous mes ami(e)s"
        count={friends.length}
        empty="Vous n’avez pas encore d’ami(e)s."
        mode="friend"
        items={friends.map((person) => ({ person }))}
      />
    </div>
  );
}
