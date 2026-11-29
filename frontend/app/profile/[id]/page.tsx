"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { useFriends } from "@/components/friends/FriendsProvider";
import { ProfileView } from "@/components/profile/ProfileView";
import { PageLoading } from "@/components/ui";
import type { CurrentUser } from "@/lib/api";
import { fetchUserProfile, type Profile } from "@/lib/profile";

export default function ProfilePage() {
  const params = useParams<{ id: string }>();
  const userId = String(params.id);

  const {
    currentUser,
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
    return <PageLoading label="Chargement du profil..." />;
  }

  if (error || !profile || !currentUser) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8">
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200"
        >
          {error || friendsError || "Profil introuvable."}
        </p>

        <Link
          href="/friends"
          className="inline-block text-sm font-semibold text-brand-600 hover:underline"
        >
          ← Retour aux amis
        </Link>
      </div>
    );
  }

  const feedUser: CurrentUser = {
    id: Number(currentUser.id),
    username: currentUser.name,
  };

  return <ProfileView profile={profile} feedUser={feedUser} />;
}
