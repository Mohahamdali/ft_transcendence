"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { useFriends } from "@/components/friends/FriendsProvider";
import {
  fetchUserProfile,
  type Profile,
} from "@/lib/profile";

export default function ProfilePage() {
  const params = useParams<{ id: string }>();
  const userId = String(params.id);

  const {
    currentUser,
    friends,
    sentIds,
    rejectedIds,
    sendRequest,
    removeFriend,
    loading: friendsLoading,
    error: friendsError,
  } = useFriends();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading(true);
      setError("");

      try {
        const data = await fetchUserProfile(userId);

        if (active) {
          setProfile(data);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossible de charger le profil."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
  }, [userId]);

  if (loading || friendsLoading) {
    return (
      <main className="p-8 text-center text-gray-600">
        Chargement du profil...
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <p className="rounded-lg bg-red-50 p-4 text-red-700">
          {error || friendsError || "Profil introuvable."}
        </p>

        <Link
          href="/friends"
          className="mt-4 inline-block text-blue-600 underline"
        >
          Retour aux amis
        </Link>
      </main>
    );
  }

  const isMe = currentUser?.id === String(profile.user_id);

  const isFriend = friends.some(
    (friend) => friend.id === String(profile.user_id)
  );

  const requestSent = sentIds.includes(String(profile.user_id));

  const fallbackAvatar =
    `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.username)}&background=e7f3ff&color=0866ff`;

  const avatar = profile.avatar || fallbackAvatar;

  const birthDate = profile.date_of_birth
    ? new Date(
        `${profile.date_of_birth}T00:00:00`
      ).toLocaleDateString("fr-FR")
    : null;

  return (
    <main className="mx-auto max-w-5xl p-4 text-gray-900 sm:p-8">

      {friendsError && (
        <p className="mb-3 rounded-lg bg-red-50 p-3 text-red-700">
          {friendsError}
        </p>
      )}

      {/* Profile Header */}
      <section className="rounded-xl bg-white p-6 shadow-sm">

        <div className="flex flex-wrap items-center gap-5">

          <img
            src={avatar}
            alt={profile.username}
            className="h-28 w-28 rounded-full border-4 border-white object-cover shadow"
          />

          <div className="min-w-0 flex-1">

            <h1 className="text-2xl font-bold">
              {profile.username}
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              {isMe
                ? "Votre profil"
                : isFriend
                  ? "Vous êtes ami(e)s"
                  : "Profil utilisateur"}
            </p>

          </div>

          {isMe ? (
            <Link
              href="/profile/edit"
              className="rounded-lg bg-[#0866ff] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Modifier le profil
            </Link>
          ) : isFriend ? (
            <button
              onClick={() => void removeFriend(String(profile.user_id))}
              className="rounded-lg bg-gray-200 px-4 py-2 text-sm font-semibold"
            >
              Retirer des amis
            </button>
          ) : (
            <button
              disabled={requestSent}
              onClick={() => void sendRequest(String(profile.user_id))}
              className="rounded-lg bg-[#0866ff] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {requestSent
                ? "Demande envoyée"
                : rejectedIds.includes(String(profile.user_id))
                  ? "Demande refusée — renvoyer"
                  : "Envoyer une demande"}
            </button>
          )}

        </div>
      </section>

      {/* Profile Information */}
      <section className="mt-5 rounded-xl bg-white p-6 shadow-sm">

        <h2 className="mb-5 text-lg font-bold">
          À propos
        </h2>

        <div className="space-y-5">

          <div>
            <h3 className="text-sm font-semibold text-gray-500">
              Biographie
            </h3>

            <p className="mt-1 text-gray-800">
              {profile.bio || "Aucune biographie renseignée."}
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-500">
              Localisation
            </h3>

            <p className="mt-1 text-gray-800">
              {profile.location || "Non renseignée"}
            </p>
          </div>

          {birthDate && (
            <div>
              <h3 className="text-sm font-semibold text-gray-500">
                Date de naissance
              </h3>

              <p className="mt-1 text-gray-800">
                {birthDate}
              </p>
            </div>
          )}

        </div>
      </section>

      <Link
        href="/friends"
        className="mt-5 inline-block text-sm font-semibold text-blue-600"
      >
        ← Retour à la liste des amis
      </Link>

    </main>
  );
}