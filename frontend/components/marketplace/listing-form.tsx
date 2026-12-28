"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { PlusIcon, XIcon } from "@/components/icons";
import { Notice, cardClass, inputClass, primaryButtonClass } from "@/components/ui";
import { apiPostMultipart } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { firstError } from "@/lib/use-api";
import { CATEGORIES, CONDITIONS, CURRENCIES, type Listing } from "./types";

const MAX_PHOTOS = 6;
const MAX_BYTES = 5 * 1024 * 1024;
const labelClass = "mb-1.5 block text-sm font-semibold text-brand-900";

export function ListingForm({ listing }: { listing?: Listing }) {
  const { t } = useI18n();
  const router = useRouter();
  const [values, setValues] = useState({
    title: listing?.title ?? "",
    price: listing?.price ?? "",
    currency: listing?.currency ?? "EUR",
    category: listing?.category ?? "other",
    condition: listing?.condition ?? "good",
    location: listing?.location ?? "",
    description: listing?.description ?? "",
  });
  const [kept, setKept] = useState(listing?.images ?? []);
  const [photos, setPhotos] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const previews = useMemo(() => photos.map((photo) => URL.createObjectURL(photo)), [photos]);
  const busy = progress !== null;

  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const field = (name: keyof typeof values) => ({
    id: `listing-${name}`,
    value: values[name],
    disabled: busy,
    className: inputClass,
    onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
  });

  function addPhotos(files: FileList | null) {
    const added = [...(files ?? [])];
    if (added.some((file) => file.size > MAX_BYTES || !/^image\/(jpeg|png|gif|webp)$/.test(file.type))) {
      setError("market.badPhoto");
      return;
    }
    if (kept.length + photos.length + added.length > MAX_PHOTOS) {
      setError("market.tooManyPhotos");
      return;
    }
    setError(null);
    setPhotos([...photos, ...added]);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = new FormData();
    Object.entries(values).forEach(([name, value]) => body.append(name, value));
    photos.forEach((photo) => body.append("images", photo));
    listing?.images
      .filter((image) => !kept.includes(image))
      .forEach((image) => body.append("remove_images", String(image.id)));
    setProgress(0);
    setError(null);
    const result = await apiPostMultipart<Listing>(
      listing ? `/api/marketplace/${listing.id}/` : "/api/marketplace/",
      body,
      setProgress,
      listing ? "PATCH" : "POST",
    ).catch(() => null);
    if (result?.ok && result.data) {
      router.push(`/marketplace/${result.data.id}`);
    } else {
      setProgress(null);
      setError(firstError(result?.data) ?? "settings.genericError");
    }
  }

  const thumbnails = [
    ...kept.map((image) => ({ url: image.url, remove: () => setKept(kept.filter((item) => item !== image)) })),
    ...previews.map((url, index) => ({ url, remove: () => setPhotos(photos.filter((_, at) => at !== index)) })),
  ];

  return (
    <form onSubmit={submit} className={`${cardClass} mx-auto max-w-2xl space-y-5 p-5 sm:p-7`}>
      <h1 className="text-2xl font-bold tracking-tight">{t(listing ? "market.edit" : "market.sell")}</h1>
      <div>
        <p className={labelClass}>{t("market.photos")}</p>
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
          {thumbnails.map(({ url, remove }) => (
            <div key={url} className="relative aspect-square overflow-hidden rounded-2xl bg-[var(--fill)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={remove}
                disabled={busy}
                aria-label={t("market.removePhoto")}
                className="absolute end-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
          ))}
          {thumbnails.length < MAX_PHOTOS && (
            <label className="grid aspect-square cursor-pointer place-items-center rounded-2xl bg-[var(--fill)] text-slate-500 transition focus-within:outline-3 focus-within:outline-brand-600/40 hover:bg-[var(--fill-strong)]">
              <PlusIcon className="h-7 w-7" />
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/gif,image/webp"
                aria-label={t("market.addPhotos")}
                disabled={busy}
                onChange={(event) => {
                  addPhotos(event.target.files);
                  event.target.value = "";
                }}
                className="sr-only"
              />
            </label>
          )}
        </div>
        <p className="mt-1.5 text-sm text-slate-500">{t("market.photosHint")}</p>
      </div>
      <div>
        <label htmlFor="listing-title" className={labelClass}>
          {t("market.title")}
        </label>
        <input {...field("title")} maxLength={100} required />
      </div>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <div>
          <label htmlFor="listing-price" className={labelClass}>
            {t("market.price")}
          </label>
          <input {...field("price")} type="number" inputMode="decimal" min="0" max="99999999" step="0.01" required />
        </div>
        <div>
          <label htmlFor="listing-currency" className={labelClass}>
            {t("market.currency")}
          </label>
          <select {...field("currency")}>
            {CURRENCIES.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="listing-category" className={labelClass}>
            {t("market.category")}
          </label>
          <select {...field("category")}>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t(`market.category.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="listing-condition" className={labelClass}>
            {t("market.condition")}
          </label>
          <select {...field("condition")}>
            {CONDITIONS.map((value) => (
              <option key={value} value={value}>
                {t(`market.condition.${value}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="listing-location" className={labelClass}>
          {t("profile.location")}
        </label>
        <input {...field("location")} maxLength={100} />
      </div>
      <div>
        <label htmlFor="listing-description" className={labelClass}>
          {t("groups.description")}
        </label>
        <textarea {...field("description")} rows={5} maxLength={3000} />
      </div>
      {error && <Notice feedback={{ type: "error", message: error }} />}
      <button type="submit" disabled={busy} className={`${primaryButtonClass} w-full !py-3`}>
        {busy ? `${t("profile.saving")} ${progress || ""}${progress ? "%" : ""}` : t(listing ? "common.save" : "market.publish")}
      </button>
    </form>
  );
}
