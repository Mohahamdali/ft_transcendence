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
import { useI18n } from "@/lib/i18n";

const labelClass = "mb-2 block text-sm font-semibold text-brand-900";

type CropTarget = {
  field: "avatar" | "cover";
  file: File;
};

export default function EditProfilePage() {
  const router = useRouter();
  const { t } = useI18n();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [today, setToday] = useState<string | undefined>(undefined);

  useEffect(() => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    setToday(`${now.getFullYear()}-${month}-${day}`);
  }, []);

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
        setFirstName(data.first_name || "");
        setLastName(data.last_name || "");
        setBio(data.bio || "");
        setLocation(data.location || "");
        setDateOfBirth(data.date_of_birth || "");
      })
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : t("errors.generic")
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
        first_name: firstName.trim(),
        last_name: lastName.trim(),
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
          : t("errors.generic")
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
      setUploadProgress(100);
      await new Promise((resolve) => setTimeout(resolve, 700));
      setProfile(updated);
      setCropTarget(null);
      setMessage(
        t("profile.imageUpdated", {
          image: field === "cover" ? t("profile.cover") : t("profile.photo"),
        })
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("profile.imageUploadFailed")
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
        t("profile.imageRemoved", {
          image: field === "cover" ? t("profile.cover") : t("profile.photo"),
        })
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("profile.imageRemoveFailed")
      );
    } finally {
      setRemovingField(null);
    }
  }

  if (loading) return <PageLoading label={t("common.loading")} />;

  if (!profile) {
    return (
      <div className="mx-auto w-full max-w-md space-y-4 px-4 text-center">
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200"
        >
          {error || t("profile.notFound")}
        </p>
        <Link href="/profile/me" className={secondaryButtonClass}>
          {t("profile.returnToProfile")}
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
          {t("profile.editHeading")}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {t("profile.editDescription")}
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
        <div className="mb-8 border-b border-slate-100 pb-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-brand-900">{t("profile.coverPhoto")}</p>
              <p className="text-xs text-slate-500">
                {t("profile.imageConstraints")}
              </p>
            </div>
            {!coverUrl && (
              <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-600">
                {t("profile.defaultCover")}
              </span>
            )}
          </div>

          <div className="relative h-36 w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:h-44">
            {coverUrl ? (
              <img
                src={coverUrl}
                alt={t("profile.currentCover")}
                className="h-full w-full object-cover"
              />
            ) : (
              <Image
                src="/connecta-hero.jpg"
                alt={t("profile.defaultCover")}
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
                ? t("profile.uploading")
                : coverUrl
                  ? t("profile.changeCover")
                  : t("profile.addCover")}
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
                  ? t("profile.saving")
                  : t("profile.removeCover")}
              </button>
            )}
          </div>
        </div>

        <div className="mb-8 flex flex-wrap items-center gap-5 border-b border-slate-100 pb-8">
          <Avatar
            name={profile.username}
            src={avatarUrl}
            className="h-24 w-24 text-3xl"
          />
          <div className="min-w-0 flex-1">
            <p className="mb-2 font-semibold text-brand-900">{t("profile.profilePhoto")}</p>
            <div className="flex flex-wrap items-center gap-3">
              <label
                className={`${primaryButtonClass} cursor-pointer ${busyAvatar ? "pointer-events-none opacity-60" : ""}`}
              >
                {uploadingField === "avatar"
                  ? t("profile.uploading")
                  : t("profile.changePhoto")}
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
                    ? t("profile.saving")
                    : t("common.delete")}
                </button>
              )}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {t("profile.imageConstraints")}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="username" className={labelClass}>
              {t("profile.username")}
            </label>
            <input
              id="username"
              type="text"
              value={profile.username}
              disabled
              className={inputClass}
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="first-name" className={labelClass}>
                {t("profile.firstName")}
              </label>
              <input
                id="first-name"
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                maxLength={60}
                autoComplete="given-name"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="last-name" className={labelClass}>
                {t("profile.lastName")}
              </label>
              <input
                id="last-name"
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                maxLength={60}
                autoComplete="family-name"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="bio" className={labelClass}>
              {t("profile.biography")}
            </label>
            <textarea
              id="bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={250}
              rows={4}
              placeholder={t("profile.bioPlaceholder")}
              className={inputClass}
            />
            <p className="mt-1 text-end text-xs text-slate-500">
              {bio.length}/250
            </p>
          </div>

          <div>
            <label htmlFor="location" className={labelClass}>
              {t("profile.location")}
            </label>
            <CityInput id="location" value={location} onChange={setLocation} />
          </div>

          <div>
            <label htmlFor="dob" className={labelClass}>
              {t("profile.birthDate")}
            </label>
            <input
              id="dob"
              type="date"
              value={dateOfBirth}
              min="1900-01-01"
              max={today}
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
              {saving ? t("profile.saving") : t("profile.save")}
            </button>
            <Link href="/profile/me" className={secondaryButtonClass}>
              {t("profile.cancel")}
            </Link>
          </div>
        </form>
      </section>

      {cropTarget && (
        <ImageCropModal
          file={cropTarget.file}
          title={
            cropTarget.field === "cover"
              ? t("profile.cropCover")
              : t("profile.cropAvatar")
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
