"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useFriends } from "@/components/friends/FriendsProvider";
import ProfileHeader from "@/components/profile/ProfileHeader";
import ProfileInfo from "@/components/profile/ProfileInfo";
import { PageLoading, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { fetchUserProfile, type Profile } from "@/lib/profile";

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
    setLoading(true);
    setError("");
    fetchUserProfile(userId)
      .then((data) => active && setProfile(data))
      .catch((err) =>
        active &&
        setError(err instanceof Error ? err.message : "Impossible de charger le profil."),
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [userId]);

  if (loading || friendsLoading) return <PageLoading label="Chargement du profil..." />;

  if (error || !profile) {
    return (
      <div className="mx-auto w-full max-w-md space-y-4 px-4 text-center">
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          {error || friendsError || "Profil introuvable."}
        </p>
        <Link href="/friends" className={secondaryButtonClass}>
          Retour aux amis
        </Link>
      </div>
    );
  }

  const profileUserId = String(profile.user_id);
  const isMe = currentUser?.id === profileUserId;
  const isFriend = friends.some((friend) => friend.id === profileUserId);
  const requestSent = sentIds.includes(profileUserId);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-5 sm:px-6 sm:py-8">
      {friendsError && (
        <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          {friendsError}
        </p>
      )}

      <ProfileHeader
        profile={profile}
        subtitle={isMe ? "Votre profil" : isFriend ? "Vous êtes ami(e)s" : "Profil utilisateur"}
        actions={
          isMe ? (
            <Link href="/profile/edit" className={primaryButtonClass}>
              Modifier le profil
            </Link>
          ) : isFriend ? (
            <>
              <Link href="/chat" className={primaryButtonClass}>
                Message
              </Link>
              <button
                type="button"
                onClick={() => void removeFriend(profileUserId)}
                className={secondaryButtonClass}
              >
                Retirer des amis
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={requestSent}
              onClick={() => void sendRequest(profileUserId)}
              className={primaryButtonClass}
            >
              {requestSent
                ? "Demande envoyée"
                : rejectedIds.includes(profileUserId)
                  ? "Demande refusée — renvoyer"
                  : "Envoyer une demande"}
            </button>
          )
        }
      />

      <ProfileInfo profile={profile} />

      <Link
        href="/friends"
        className="mt-6 inline-block text-sm font-semibold text-brand-600 hover:underline"
      >
        ← Retour à la liste des amis
      </Link>
    </div>
  );
}
