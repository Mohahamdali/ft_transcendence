"use client";

// aya changement anbghi ndir fi profile dyali
import { useEffect, useState } from "react";
import Link from "next/link";

import {
  fetchMyProfile,
  updateMyProfile,
  uploadProfileAvatar,
  type Profile,
} from "@/lib/profile";

export default function EditProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);

  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadProfile() {
      try {
        const data = await fetchMyProfile();

        setProfile(data);
        setBio(data.bio || "");
        setLocation(data.location || "");
        setDateOfBirth(data.date_of_birth || "");
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Impossible de charger le profil."
        );
      } finally {
        setLoading(false);
      }
    }

    void loadProfile();
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const updatedProfile = await updateMyProfile({
        bio,
        location,
        date_of_birth: dateOfBirth || null,
      });

      setProfile(updatedProfile);
      setMessage("Votre profil a été modifié avec succès.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erreur lors de la modification."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    setError("");
    setMessage("");

    if (!file.type.startsWith("image/")) {
      setError("Veuillez sélectionner une image.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("La taille de l'image ne doit pas dépasser 5 MB.");
      event.target.value = "";
      return;
    }

    setUploading(true);

    try {
      const updatedProfile = await uploadProfileAvatar(file);

      setProfile(updatedProfile);
      setMessage("Votre photo de profil a été modifiée.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'envoi de l'image."
      );
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  if (loading) {
    return <main className="p-8">Chargement...</main>;
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <p className="text-red-600">
          {error || "Profil introuvable."}
        </p>
        <Link href="/profile/me" className="text-blue-600 underline">
          Retour au profil
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl p-4 text-gray-900 sm:p-8">

      <div className="mb-6">
        <h1 className="text-2xl font-bold">Modifier mon profil</h1>
        <p className="mt-1 text-sm text-gray-500">
          Modifiez vos informations personnelles.
        </p>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {message && (
        <p className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
          {message}
        </p>
      )}

      <section className="rounded-xl bg-white p-6 shadow-sm">

        {/* Avatar */}
        <div className="mb-8 flex items-center gap-5">

          {profile.avatar ? (
            <img
              src={profile.avatar}
              alt="Avatar"
              className="h-24 w-24 rounded-full border object-cover"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-blue-100 text-3xl font-bold text-blue-600">
              {profile.username.charAt(0).toUpperCase()}
            </div>
          )}

          <div>
            <p className="mb-2 font-semibold">Photo de profil</p>

            <label className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
              {uploading ? "Envoi en cours..." : "Changer la photo"}

              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading}
                onChange={handleAvatarChange}
              />
            </label>

            <p className="mt-2 text-xs text-gray-500">
              Image maximum 5 MB.
            </p>
          </div>
        </div>

        {/* Edit Form */}
        <form onSubmit={handleSubmit} className="space-y-5">

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Username
            </label>

            <input
              type="text"
              value={profile.username}
              disabled
              className="w-full rounded-lg border bg-gray-100 px-4 py-3 text-gray-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Biographie
            </label>

            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={250}
              rows={4}
              placeholder="Parlez un peu de vous..."
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
            />

            <p className="mt-1 text-right text-xs text-gray-500">
              {bio.length}/250
            </p>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Localisation
            </label>

            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              maxLength={100}
              placeholder="Votre ville"
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Date de naissance
            </label>

            <input
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="w-full rounded-lg border px-4 py-3 outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-3">

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Enregistrement..." : "Enregistrer"}
            </button>

            <Link
              href="/profile/me"
              className="rounded-lg bg-gray-200 px-6 py-3 font-semibold text-gray-700 hover:bg-gray-300"
            >
              Annuler
            </Link>

          </div>

        </form>
      </section>
    </main>
  );
}
