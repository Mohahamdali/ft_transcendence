"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ProfileHeader from "@/components/profile/ProfileHeader";
import ProfileInfo from "@/components/profile/ProfileInfo";
import { PageLoading, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { fetchMyProfile, type Profile } from "@/lib/profile";

export default function MyProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchMyProfile()
      .then((data) => active && setProfile(data))
      .catch((err) =>
        active &&
        setError(err instanceof Error ? err.message : "Impossible de charger votre profil."),
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <PageLoading label="Chargement de votre profil..." />;

  if (error || !profile) {
    return (
      <div className="mx-auto w-full max-w-md space-y-4 px-4 text-center">
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          {error || "Profil introuvable."}
        </p>
        <Link href="/login" className={primaryButtonClass}>
          Se connecter
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-5 sm:px-6 sm:py-8">
      <ProfileHeader
        profile={profile}
        subtitle="Mon profil"
        actions={
          <>
            <Link href="/settings/security" className={secondaryButtonClass}>
              Paramètres
            </Link>
            <Link href="/profile/edit" className={primaryButtonClass}>
              Modifier le profil
            </Link>
          </>
        }
      />
      <ProfileInfo profile={profile} alwaysShowBirthDate />
    </div>
  );
}
