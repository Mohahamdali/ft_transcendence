"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import FriendCard from "@/components/friends/FriendCard";
import { useFriends } from "@/components/friends/FriendsProvider";
import type { Person } from "@/components/friends/types";
import { EmptyNote, PageLoading, primaryButtonClass } from "@/components/ui";

type Item = { person: Person; requestId?: number };

function Section({
  id,
  title,
  count,
  empty,
  mode,
  items,
}: {
  id: string;
  title: ReactNode;
  count?: number;
  empty: string;
  mode: "invitation" | "suggestion" | "friend" | "sent";
  items: Item[];
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-brand-900">
        {title}
        {count !== undefined && (
          <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-600">
            {count}
          </span>
        )}
      </h2>
      {items.length ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {items.map((item) => (
            <FriendCard
              key={`${mode}-${item.requestId ?? item.person.id}`}
              person={item.person}
              mode={mode}
              requestId={item.requestId}
            />
          ))}
        </div>
      ) : (
        <EmptyNote>{empty}</EmptyNote>
      )}
    </section>
  );
}

export default function FriendsPage() {
  const { users, friends, invitations, sentRequests, sentIds, loading, error } = useFriends();

  const suggestions = useMemo(
    () =>
      users.filter(
        (u) =>
          !friends.some((f) => f.id === u.id) &&
          !invitations.some((i) => i.person.id === u.id) &&
          !sentIds.includes(u.id),
      ),
    [users, friends, invitations, sentIds],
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
        title="Invitations"
        count={invitations.length}
        empty="Aucune invitation en attente."
        mode="invitation"
        items={invitations}
      />
      <Section
        id="sent-requests"
        title="Demandes envoyées"
        count={sentRequests.length}
        empty="Aucune demande envoyée en attente."
        mode="sent"
        items={sentRequests}
      />
      <Section
        id="suggestions"
        title="Suggestions"
        empty="Aucune suggestion disponible."
        mode="suggestion"
        items={suggestions.map((person) => ({ person }))}
      />
      <Section
        id="all-friends"
        title="Tous mes ami(e)s"
        count={friends.length}
        empty="Vous n’avez pas encore d’ami(e)s."
        mode="friend"
        items={friends.map((person) => ({ person }))}
      />
    </div>
  );
}
