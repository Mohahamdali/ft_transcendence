"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import CityInput from "@/components/profile/CityInput";
import { Avatar, PageLoading, cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import {
  avatarSrc,
  fetchMyProfile,
  updateMyProfile,
  uploadProfileAvatar,
  type Profile,
} from "@/lib/profile";

const labelClass = "mb-2 block text-sm font-semibold text-brand-900";

export default function EditProfilePage() {
  const router = useRouter();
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
    fetchMyProfile()
      .then((data) => {
        setProfile(data);
        setBio(data.bio || "");
        setLocation(data.location || "");
        setDateOfBirth(data.date_of_birth || "");
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Impossible de charger le profil."),
      )
      .finally(() => setLoading(false));
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await updateMyProfile({
        bio,
        location,
        date_of_birth: dateOfBirth || null,
      });
      router.push("/profile/me");
      return;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de la modification.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    setError("");
    setMessage("");

    if (!file.type.startsWith("image/")) {
      setError("Veuillez sélectionner une image.");
      input.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("La taille de l'image ne doit pas dépasser 5 MB.");
      input.value = "";
      return;
    }

    setUploading(true);
    try {
      setProfile(await uploadProfileAvatar(file));
      setMessage("Votre photo de profil a été modifiée.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'envoi de l'image.");
    } finally {
      setUploading(false);
      input.value = "";
    }
  }

  if (loading) return <PageLoading label="Chargement..." />;

  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-md space-y-4 px-4 text-center">
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          {error || "Profil introuvable."}
        </p>
        <Link href="/profile/me" className={secondaryButtonClass}>
          Retour au profil
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-5 sm:px-6 sm:py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-brand-900">Modifier mon profil</h1>
        <p className="mt-1 text-sm text-slate-500">Modifiez vos informations personnelles.</p>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 ring-1 ring-emerald-200">
          {message}
        </p>
      )}

      <section className={`p-6 sm:p-8 ${cardClass}`}>
        <div className="mb-8 flex items-center gap-5">
          <Avatar
            name={profile.username}
            src={avatarSrc(profile.avatar)}
            className="h-24 w-24 text-3xl"
          />
          <div>
            <p className="mb-2 font-semibold text-brand-900">Photo de profil</p>
            <label
              className={`${primaryButtonClass} cursor-pointer ${uploading ? "opacity-60" : ""}`}
            >
              {uploading ? "Envoi en cours..." : "Changer la photo"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading}
                onChange={handleAvatarChange}
              />
            </label>
            <p className="mt-2 text-xs text-slate-500">Image maximum 5 MB.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="username" className={labelClass}>
              Username
            </label>
            <input id="username" type="text" value={profile.username} disabled className={inputClass} />
          </div>

          <div>
            <label htmlFor="bio" className={labelClass}>
              Biographie
            </label>
            <textarea
              id="bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={250}
              rows={4}
              placeholder="Parlez un peu de vous..."
              className={inputClass}
            />
            <p className="mt-1 text-right text-xs text-slate-500">{bio.length}/250</p>
          </div>

          <div>
            <label htmlFor="location" className={labelClass}>
              Localisation
            </label>
            <CityInput id="location" value={location} onChange={setLocation} />
          </div>

          <div>
            <label htmlFor="dob" className={labelClass}>
              Date de naissance
            </label>
            <input
              id="dob"
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-3">
            <button type="submit" disabled={saving} className={primaryButtonClass}>
              {saving ? "Enregistrement..." : "Enregistrer"}
            </button>
            <Link href="/profile/me" className={secondaryButtonClass}>
              Annuler
            </Link>
          </div>
        </form>
      </section>
    </div>
  );
}
