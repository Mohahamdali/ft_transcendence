"use client";


// PostgreSQL (get les donnes Profile et  User ) et apres 
// Django Profile API (GET /api/profile/me/)
// fetchMyProfile()  (frontend/lib/profile.ts)
// My Profile Page (afficher liya les infos dyali ana)


import { useEffect, useState } from "react";
import Link from "next/link";

import {
  fetchMyProfile,
  type Profile,
} from "@/lib/profile";

export default function MyProfilePage() {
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

  if (loading) {
    return (
      <main className="p-8 text-center text-gray-600">
        Chargement de votre profil...
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <p className="rounded-lg bg-red-50 p-4 text-red-700">
          {error}
        </p>
        <Link
          href="/login"
          className="mt-4 inline-block text-blue-600 underline"
        >
          Se connecter
        </Link>
      </main>
    );
  }

  if (!profile) {
    return <main className="p-8">Profil introuvable.</main>;
  }

  const birthDate = profile.date_of_birth
    ? new Date(`${profile.date_of_birth}T00:00:00`).toLocaleDateString("fr-FR")
    : "Non renseignée";

  return (
    <main className="mx-auto max-w-4xl p-4 text-gray-900 sm:p-8">

      {/* Profile Header */}
      <section className="rounded-xl bg-white p-6 shadow-sm">

        <div className="flex flex-wrap items-center gap-5">

          {profile.avatar ? (
            <img
              src={profile.avatar}
              alt={`Photo de ${profile.username}`}
              className="h-28 w-28 rounded-full border-4 border-white object-cover shadow"
            />
          ) : (
            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-blue-100 text-4xl font-bold text-blue-600">
              {profile.username.charAt(0).toUpperCase()}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold">
              {profile.username}
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Mon profil
            </p>
          </div>

          <Link
            href="/profile/edit"
            className="rounded-lg bg-[#0866ff] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Modifier le profil
          </Link>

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

          <div>
            <h3 className="text-sm font-semibold text-gray-500">
              Date de naissance
            </h3>
            <p className="mt-1 text-gray-800">
              {birthDate}
            </p>
          </div>

        </div>
      </section>

    </main>
  );
}
