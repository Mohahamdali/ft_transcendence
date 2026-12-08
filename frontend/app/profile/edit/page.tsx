"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import CityInput from "@/components/profile/CityInput";
import ImageCropModal from "@/components/profile/ImageCropModal";
import {
  Avatar,
  PageLoading,
  cardClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";
import {
  avatarSrc,
  fetchMyProfile,
  removeProfileImage,
  updateMyProfile,
  uploadProfileImage,
  validateProfileImageFile,
  type Profile,
} from "@/lib/profile";

const labelClass = "mb-2 block text-sm font-semibold text-brand-900";

type CropTarget = {
  field: "avatar" | "cover";
  file: File;
};

export default function EditProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<
    "avatar" | "cover" | null
  >(null);
  const [removingField, setRemovingField] = useState<
    "avatar" | "cover" | null
  >(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [cropTarget, setCropTarget] = useState<CropTarget | null>(null);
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
        setError(
          err instanceof Error
            ? err.message
            : "Impossible de charger le profil."
        )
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
      setError(
        err instanceof Error
          ? err.message
          : "Erreur lors de la modification."
      );
    } finally {
      setSaving(false);
    }
  }

  function handleSelectImage(
    field: "avatar" | "cover",
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    setError("");
    setMessage("");

    const validationError = validateProfileImageFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setCropTarget({ field, file });
  }

  async function handleConfirmCrop(croppedFile: File) {
    if (!cropTarget) return;
    const { field } = cropTarget;

    setError("");
    setMessage("");
    setUploadingField(field);
    setUploadProgress(0);
    try {
      const updated = await uploadProfileImage(
        field,
        croppedFile,
        setUploadProgress
      );
      // The upload is near-instant on a fast connection, so hold the completed
      // bar briefly to let the fill animation play and stay visible.
      setUploadProgress(100);
      await new Promise((resolve) => setTimeout(resolve, 700));
      setProfile(updated);
      setCropTarget(null);
      setMessage(
        field === "cover"
          ? "Votre photo de couverture a été modifiée."
          : "Votre photo de profil a été modifiée."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'envoi de l'image."
      );
    } finally {
      setUploadingField(null);
      setUploadProgress(null);
    }
  }

  async function handleRemoveImage(field: "avatar" | "cover") {
    setError("");
    setMessage("");
    setRemovingField(field);
    try {
      const updated = await removeProfileImage(field);
      setProfile(updated);
      setMessage(
        field === "cover"
          ? "Votre photo de couverture a été supprimée."
          : "Votre photo de profil a été supprimée."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erreur lors de la suppression de l'image."
      );
    } finally {
      setRemovingField(null);
    }
  }

  if (loading) return <PageLoading label="Chargement..." />;

  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-md space-y-4 px-4 text-center">
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200"
        >
          {error || "Profil introuvable."}
        </p>
        <Link href="/profile/me" className={secondaryButtonClass}>
          Retour au profil
        </Link>
      </div>
    );
  }

  const coverUrl = avatarSrc(profile.cover);
  const avatarUrl = avatarSrc(profile.avatar);
  const busyCover = uploadingField === "cover" || removingField === "cover";
  const busyAvatar = uploadingField === "avatar" || removingField === "avatar";

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-5 sm:px-6 sm:py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-brand-900">
          Modifier mon profil
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Modifiez votre couverture, votre photo et vos informations personnelles.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200"
        >
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700 ring-1 ring-emerald-200"
        >
          {message}
        </p>
      )}

      <section className={`p-6 sm:p-8 ${cardClass}`}>
        {/* Cover Image Section */}
        <div className="mb-8 border-b border-slate-100 pb-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-brand-900">Photo de couverture</p>
              <p className="text-xs text-slate-500">
                JPEG, PNG, GIF ou WebP · Maximum 5 MB.
              </p>
            </div>
            {!coverUrl && (
              <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-600">
                Couverture par défaut
              </span>
            )}
          </div>

          <div className="relative h-36 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:h-44">
            {coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={coverUrl}
                alt="Couverture actuelle"
                className="h-full w-full object-cover"
              />
            ) : (
              <Image
                src="/connecta-hero.jpg"
                alt="Couverture par défaut"
                fill
                sizes="(min-width: 640px) 608px, 100vw"
                className="object-cover"
              />
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label
              className={`${primaryButtonClass} cursor-pointer ${busyCover ? "pointer-events-none opacity-60" : ""}`}
            >
              {uploadingField === "cover"
                ? "Envoi en cours..."
                : coverUrl
                  ? "Changer la couverture"
                  : "Ajouter une couverture"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                className="hidden"
                disabled={busyCover}
                onChange={(event) => handleSelectImage("cover", event)}
              />
            </label>

            {coverUrl && (
              <button
                type="button"
                disabled={busyCover}
                onClick={() => void handleRemoveImage("cover")}
                className={`${secondaryButtonClass} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
              >
                {removingField === "cover"
                  ? "Suppression..."
                  : "Supprimer la couverture"}
              </button>
            )}
          </div>
        </div>

        {/* Profile Picture (Avatar) Section */}
        <div className="mb-8 flex flex-wrap items-center gap-5 border-b border-slate-100 pb-8">
          <Avatar
            name={profile.username}
            src={avatarUrl}
            className="h-24 w-24 text-3xl"
          />
          <div className="min-w-0 flex-1">
            <p className="mb-2 font-semibold text-brand-900">Photo de profil</p>
            <div className="flex flex-wrap items-center gap-3">
              <label
                className={`${primaryButtonClass} cursor-pointer ${busyAvatar ? "pointer-events-none opacity-60" : ""}`}
              >
                {uploadingField === "avatar"
                  ? "Envoi en cours..."
                  : "Changer la photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  className="hidden"
                  disabled={busyAvatar}
                  onChange={(event) => handleSelectImage("avatar", event)}
                />
              </label>

              {avatarUrl && (
                <button
                  type="button"
                  disabled={busyAvatar}
                  onClick={() => void handleRemoveImage("avatar")}
                  className={`${secondaryButtonClass} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
                >
                  {removingField === "avatar"
                    ? "Suppression..."
                    : "Supprimer"}
                </button>
              )}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              JPEG, PNG, GIF ou WebP · Maximum 5 MB.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="username" className={labelClass}>
              Username
            </label>
            <input
              id="username"
              type="text"
              value={profile.username}
              disabled
              className={inputClass}
            />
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
            <p className="mt-1 text-right text-xs text-slate-500">
              {bio.length}/250
            </p>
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
            <button
              type="submit"
              disabled={saving}
              className={primaryButtonClass}
            >
              {saving ? "Enregistrement..." : "Enregistrer"}
            </button>
            <Link href="/profile/me" className={secondaryButtonClass}>
              Annuler
            </Link>
          </div>
        </form>
      </section>

      {cropTarget && (
        <ImageCropModal
          file={cropTarget.file}
          title={
            cropTarget.field === "cover"
              ? "Recadrer la photo de couverture"
              : "Recadrer la photo de profil"
          }
          aspect={cropTarget.field === "cover" ? 16 / 5 : 1}
          outputWidth={cropTarget.field === "cover" ? 1280 : 512}
          outputHeight={cropTarget.field === "cover" ? 400 : 512}
          circular={cropTarget.field === "avatar"}
          saving={uploadingField !== null}
          uploadProgress={uploadProgress}
          onCancel={() => setCropTarget(null)}
          onConfirm={handleConfirmCrop}
        />
      )}
    </div>
  );
}
