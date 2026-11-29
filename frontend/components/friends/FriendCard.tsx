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
    dismissSuggestion,
    sentIds,
    rejectedIds,
  } = useFriends();

  const sent = sentIds.includes(person.id);
  const mutualCount = person.mutualCount ?? 0;

  return (
    <article className="group relative flex h-full flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center transition hover:z-20 hover:border-brand-200 hover:shadow-md">
      <Link href={`/profile/${person.id}`} aria-label={`Profil de ${person.name}`}>
        <Avatar name={person.name} src={person.avatar} className="h-20 w-20 text-3xl ring-0" />
      </Link>

      <Link
        href={`/profile/${person.id}`}
        className="mt-3 block max-w-full truncate text-sm font-semibold text-brand-900 hover:text-brand-600"
      >
        {person.name}
      </Link>

      <p className="mt-1 text-xs text-slate-500">
        {mutualCount} {mutualCount === 1 ? "ami en commun" : "amis en commun"}
      </p>

      {/* Hover Profile Summary */}
      <div
        role="tooltip"
        className="pointer-events-none invisible absolute left-1/2 top-full z-30 mt-2 w-64 -translate-x-1/2 overflow-hidden rounded-2xl border border-slate-200 bg-white text-left opacity-0 shadow-xl transition-all duration-200 group-hover:visible group-hover:opacity-100"
      >
        <div className="relative h-20 w-full bg-gradient-to-r from-brand-500 via-brand-400 to-brand-300">
          {person.cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={person.cover}
              alt={`Couverture de ${person.name}`}
              className="h-full w-full object-cover"
            />
          )}
        </div>
        <div className="px-4 pb-4">
          <div className="-mt-7 mb-2 flex items-end justify-between">
            <Avatar
              name={person.name}
              src={person.avatar}
              className="h-14 w-14 text-xl ring-2 ring-white"
            />
          </div>
          <p className="truncate text-sm font-bold text-brand-900">{person.name}</p>
          <p className="text-xs text-slate-500">
            {mutualCount} {mutualCount === 1 ? "ami en commun" : "amis en commun"}
          </p>
          {person.location && (
            <p className="mt-1.5 truncate text-xs text-slate-600">
              📍 {person.location}
            </p>
          )}
          {person.bio ? (
            <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">{person.bio}</p>
          ) : (
            <p className="mt-1.5 text-xs italic text-slate-400">Aucune bio renseignée</p>
          )}
        </div>
      </div>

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
          <>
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
            <button
              type="button"
              onClick={() => dismissSuggestion(person.id)}
              className={`${smallSecondary} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
            >
              Supprimer
            </button>
          </>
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
            <Link href={`/chat?user=${person.id}`} className={smallPrimary}>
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
