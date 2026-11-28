"use client";

import Link from "next/link";
import { Avatar, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import type { Person } from "./types";
import { useFriends } from "./FriendsProvider";

const smallPrimary = `${primaryButtonClass} w-full !px-3 !py-2`;
const smallSecondary = `${secondaryButtonClass} w-full !px-3 !py-2`;

export default function FriendCard({
  person,
  mode,
  requestId,
}: {
  person: Person;
  mode: "invitation" | "suggestion" | "friend" | "sent";
  requestId?: number;
}) {
  const {
    acceptRequest,
    rejectRequest,
    sendRequest,
    removeFriend,
    cancelRequest,
    sentIds,
    rejectedIds,
  } = useFriends();

  const sent = sentIds.includes(person.id);

  return (
    <article className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center transition hover:border-brand-200">
      <Link href={`/profile/${person.id}`} aria-label={`Profil de ${person.name}`}>
        <Avatar name={person.name} src={person.avatar} className="h-20 w-20 text-3xl ring-0" />
      </Link>

      <Link
        href={`/profile/${person.id}`}
        className="mt-3 block max-w-full truncate text-sm font-semibold text-brand-900 hover:text-brand-600"
      >
        {person.name}
      </Link>

      <div className="mt-4 w-full space-y-2">
        {mode === "invitation" && (
          <>
            <button
              type="button"
              onClick={() => requestId && void acceptRequest(requestId)}
              className={smallPrimary}
            >
              Accepter
            </button>
            <button
              type="button"
              onClick={() => requestId && void rejectRequest(requestId)}
              className={smallSecondary}
            >
              Refuser
            </button>
          </>
        )}

        {mode === "suggestion" && (
          <button
            type="button"
            disabled={sent}
            onClick={() => void sendRequest(person.id)}
            className={smallPrimary}
          >
            {sent
              ? "Demande envoyée"
              : rejectedIds.includes(person.id)
                ? "Refusée — renvoyer"
                : "Ajouter"}
          </button>
        )}

        {mode === "sent" && (
          <>
            <p className="text-xs text-slate-500">Demande en attente</p>
            <button
              type="button"
              onClick={() => requestId && void cancelRequest(requestId)}
              className={`${smallSecondary} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
            >
              Annuler
            </button>
          </>
        )}

        {mode === "friend" && (
          <>
            <Link href="/chat" className={smallPrimary}>
              Message
            </Link>
            <button
              type="button"
              onClick={() => void removeFriend(person.id)}
              className={`${smallSecondary} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
            >
              Retirer
            </button>
          </>
        )}
      </div>
    </article>
  );
}
