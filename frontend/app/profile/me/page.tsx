"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { useFriends } from "@/components/friends/FriendsProvider";
import { ProfileView } from "@/components/profile/ProfileView";
import { PageLoading } from "@/components/ui";
import type { CurrentUser } from "@/lib/api";
import { fetchMyProfile, type Profile } from "@/lib/profile";

export default function MyProfilePage() {
  const { currentUser, loading: friendsLoading } = useFriends();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const data = await fetchMyProfile();

        if (active) {
          setProfile(data);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossible de charger votre profil."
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
  }, []);

  if (loading || friendsLoading) {
    return <PageLoading label="Chargement de votre profil..." />;
  }

  if (error || !profile) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8">
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200"
        >
          {error || "Profil introuvable."}
        </p>
        <Link
          href="/login"
          className="inline-block text-sm font-semibold text-brand-600 hover:underline"
        >
          Se connecter
        </Link>
      </div>
    );
  }

  const feedUser: CurrentUser = currentUser
    ? { id: Number(currentUser.id), username: currentUser.name }
    : { id: profile.user_id, username: profile.username };

  return <ProfileView profile={profile} feedUser={feedUser} />;
}
