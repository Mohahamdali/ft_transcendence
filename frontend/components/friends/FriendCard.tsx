"use client";

import Link from "next/link";
import type { Person } from "./types";
import { useFriends } from "./FriendsProvider";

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
    <article className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <Link href={`/profile/${person.id}`}>
        <img
          src={person.avatar}
          alt={person.name}
          className="h-36 w-full object-cover"
        />
      </Link>

      <div className="p-3">
        <Link
          href={`/profile/${person.id}`}
          className="block truncate text-sm font-semibold hover:underline"
        >
          {person.name}
        </Link>

        {mode === "invitation" && (
          <div className="mt-3 space-y-2">
            <button
              onClick={() => requestId && void acceptRequest(requestId)}
              className="w-full rounded-md bg-[#0866ff] py-2 text-sm font-semibold text-white"
            >
              Accepter
            </button>

            <button
              onClick={() => requestId && void rejectRequest(requestId)}
              className="w-full rounded-md bg-gray-200 py-2 text-sm font-semibold"
            >
              Refuser
            </button>
          </div>
        )}

        {mode === "suggestion" && (
          <button
            disabled={sent}
            onClick={() => void sendRequest(person.id)}
            className="mt-3 w-full rounded-md bg-blue-50 py-2 text-sm font-semibold text-blue-700 disabled:opacity-60"
          >
            {sent
              ? "Demande envoyée"
              : rejectedIds.includes(person.id)
                ? "Demande refusée — renvoyer"
                : "Envoyer une demande"}
          </button>
        )}

        {mode === "sent" && (
          <div className="mt-3 space-y-2">
            <p className="text-center text-xs text-gray-500">
              Demande en attente
            </p>

            <button
              onClick={() => requestId && void cancelRequest(requestId)}
              className="w-full rounded-md bg-gray-200 py-2 text-sm font-semibold text-gray-700 hover:bg-red-100 hover:text-red-700"
            >
              Annuler la demande
            </button>
          </div>
        )}

        {mode === "friend" && (
          <button
            onClick={() => void removeFriend(person.id)}
            className="mt-3 w-full rounded-md bg-gray-200 py-2 text-sm font-semibold"
          >
            Retirer des ami(e)s
          </button>
        )}
      </div>
    </article>
  );
}