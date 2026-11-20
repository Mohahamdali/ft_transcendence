
"use client";

import { useMemo } from "react";
import FriendCard from "@/components/friends/FriendCard";
import { FriendsProvider, useFriends } from "@/components/friends/FriendsProvider";

function FriendsContent() {
  const {
    users,
    friends,
    invitations,
    sentRequests,
    sentIds,
    loading,
    error,
    currentUser,
  } = useFriends();

  const suggestions = useMemo(
    () =>
      users.filter(
        (u) =>
          !friends.some((f) => f.id === u.id) &&
          !invitations.some((i) => i.person.id === u.id) &&
          !sentIds.includes(u.id)
      ),
    [users, friends, invitations, sentIds]
  );

  if (loading) {
    return <main className="p-8 text-gray-600">Chargement de vos amis...</main>;
  }

  return (
    <main className="mx-auto max-w-6xl p-4 text-gray-900 sm:p-7">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Ami(e)s</h1>
          <p className="mt-1 text-sm text-gray-500">
            Gérez vos amis et vos invitations
          </p>
        </div>

        {currentUser && (
          <span className="text-sm text-gray-500">
            Connecté(e) : {currentUser.name}
          </span>
        )}
      </div>

      {error && (
        <div className="mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section id="invitations" className="mb-8">
        <h2 className="mb-3 text-lg font-bold">
          Invitations ({invitations.length})
        </h2>

        {invitations.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {invitations.map((item) => (
              <FriendCard
                key={item.requestId}
                person={item.person}
                mode="invitation"
                requestId={item.requestId}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-lg bg-white p-6 text-center text-sm text-gray-500">
            Aucune invitation en attente.
          </p>
        )}
      </section>

      <section id="sent-requests" className="mb-8 border-t pt-6">
        <h2 className="mb-3 text-lg font-bold">
          Demandes envoyées ({sentRequests.length})
        </h2>

        {sentRequests.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {sentRequests.map((item) => (
              <FriendCard
                key={item.requestId}
                person={item.person}
                mode="sent"
                requestId={item.requestId}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-lg bg-white p-6 text-center text-sm text-gray-500">
            Aucune demande envoyée en attente.
          </p>
        )}
      </section>

      <section id="suggestions" className="mb-8 border-t pt-6">
        <h2 className="mb-3 text-lg font-bold">Suggestions</h2>

        {suggestions.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {suggestions.map((u) => (
              <FriendCard key={u.id} person={u} mode="suggestion" />
            ))}
          </div>
        ) : (
          <p className="rounded-lg bg-white p-6 text-center text-sm text-gray-500">
            Aucune suggestion disponible.
          </p>
        )}
      </section>

      <section id="all-friends" className="border-t pt-6">
        <h2 className="mb-3 text-lg font-bold">
          Tous mes ami(e)s ({friends.length})
        </h2>

        {friends.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {friends.map((u) => (
              <FriendCard key={u.id} person={u} mode="friend" />
            ))}
          </div>
        ) : (
          <p className="rounded-lg bg-white p-6 text-center text-sm text-gray-500">
            Vous n’avez pas encore d’ami(e)s.
          </p>
        )}
      </section>
    </main>
  );
}

export default function FriendsPage() {
  return (
    <FriendsProvider>
      <FriendsContent />
    </FriendsProvider>
  );
}
