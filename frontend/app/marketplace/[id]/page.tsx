"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ImageIcon, MapPinIcon } from "@/components/icons";
import { formatPrice, type Listing } from "@/components/marketplace/types";
import { Modal } from "@/components/modal";
import { timeAgo } from "@/components/posts-feed/time-ago";
import { Avatar, Notice, PageLoading, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import { apiDelete, apiPatch, apiPost, tooManyRequests } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { firstError, useApi } from "@/lib/use-api";

export default function ListingPage() {
  const { id } = useParams<{ id: string }>();
  const { t, locale } = useI18n();
  const router = useRouter();
  const { user, loading: userLoading } = useCurrentUser();
  const path = `/api/marketplace/${encodeURIComponent(id)}/`;
  const { data: listing, setData, status } = useApi<Listing>(user ? path : null);
  const [photo, setPhoto] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<{ message: string; values?: Record<string, number> } | null>(null);

  if (userLoading || (user && !listing && status === null)) return <PageLoading label={t("common.loading")} />;
  if (!user || !listing) {
    return <Notice feedback={{ type: "error", message: user ? "market.notFound" : "settings.loginRequired" }} />;
  }

  const mine = listing.seller.id === user.id;
  const image = listing.images[photo] ?? listing.images[0];
  const text = message ?? t("market.defaultMessage");

  async function contact(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await apiPost<{ room_name: string }>(`${path}contact/`, { message: text }).catch(() => null);
    setBusy(false);
    if (result?.ok && result.data) router.push(`/chat?room=${result.data.room_name}`);
    else if (result?.status === 429) setError(tooManyRequests(result.retryAfter));
    else setError({ message: firstError(result?.data) ?? "settings.genericError" });
  }

  async function toggleSold() {
    setBusy(true);
    const result = await apiPatch<Listing>(path, { is_sold: !listing?.is_sold }).catch(() => null);
    setBusy(false);
    if (result?.ok && result.data) setData(result.data);
    else setError({ message: "settings.genericError" });
  }

  async function remove() {
    setBusy(true);
    const result = await apiDelete(path).catch(() => null);
    setBusy(false);
    setConfirming(false);
    if (result?.ok) router.push("/marketplace");
    else setError({ message: "settings.genericError" });
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl items-start gap-6 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="rise">
        <div className="relative aspect-square overflow-hidden rounded-[2rem] bg-[var(--fill-strong)]">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image.url} alt={listing.title} className="h-full w-full object-contain" />
          ) : (
            <span className="grid h-full place-items-center text-slate-400">
              <ImageIcon className="h-16 w-16" />
            </span>
          )}
        </div>
        {listing.images.length > 1 && (
          <div className="mt-3 flex gap-2 overflow-x-auto p-1">
            {listing.images.map((item, index) => (
              <button
                key={item.id}
                type="button"
                aria-label={t("market.showPhoto", { number: index + 1 })}
                aria-pressed={item === image}
                onClick={() => setPhoto(index)}
                className="h-16 w-16 shrink-0 overflow-hidden rounded-xl ring-brand-600 ring-offset-2 aria-pressed:ring-2"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <section className="rise space-y-5 rounded-[2rem] bg-white p-6 shadow-[var(--card-shadow)]" style={{ animationDelay: "80ms" }}>
        <div>
          {listing.is_sold && (
            <span className="mb-2 inline-block rounded-full bg-brand-900 px-3 py-1 text-xs font-semibold text-white">
              {t("market.sold")}
            </span>
          )}
          <h1 className="break-words text-2xl font-bold tracking-tight">
            <bdi>{listing.title}</bdi>
          </h1>
          <p className="mt-1 text-3xl font-semibold tracking-tight">{formatPrice(listing, locale, t("market.free"))}</p>
          <p className="mt-2 text-sm text-slate-500">
            {t(`market.category.${listing.category}`)} · {t(`market.condition.${listing.condition}`)} ·{" "}
            {timeAgo(listing.created_at, locale)}
          </p>
          {listing.location && (
            <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
              <MapPinIcon className="h-4 w-4" />
              {listing.location}
            </p>
          )}
        </div>
        {listing.description && (
          <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-600">
            <bdi>{listing.description}</bdi>
          </p>
        )}
        <Link
          href={`/profile/${listing.seller.id}`}
          className="flex items-center gap-3 rounded-2xl bg-[var(--fill)] p-3 transition hover:bg-[var(--fill-strong)]"
        >
          <Avatar name={listing.seller.username} src={listing.seller.avatar} className="h-11 w-11 !ring-0" />
          <span className="min-w-0">
            <span className="block text-xs text-slate-500">{t("market.seller")}</span>
            <span className="block truncate font-semibold">{listing.seller.username}</span>
          </span>
        </Link>
        {error && <Notice feedback={{ type: "error", ...error }} />}
        {mine ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void toggleSold()} className={primaryButtonClass}>
              {t(listing.is_sold ? "market.markAvailable" : "market.markSold")}
            </button>
            <Link href={`/marketplace/${listing.id}/edit`} className={secondaryButtonClass}>
              {t("common.edit")}
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(true)}
              className={`${secondaryButtonClass} !text-[var(--danger)]`}
            >
              {t("common.delete")}
            </button>
          </div>
        ) : (
          !listing.is_sold && (
            <form onSubmit={contact} className="space-y-2.5">
              <textarea
                value={text}
                onChange={(event) => setMessage(event.target.value)}
                aria-label={t("market.message")}
                rows={2}
                maxLength={1000}
                required
                className={inputClass}
              />
              <button type="submit" disabled={busy || !text.trim()} className={`${primaryButtonClass} w-full !py-3`}>
                {t("market.contact")}
              </button>
              <p className="text-xs text-slate-500">{t("market.safety")}</p>
            </form>
          )
        )}
      </section>
      {confirming && (
        <Modal title={t("market.deleteTitle")} onClose={() => setConfirming(false)}>
          <p className="text-slate-600">{t("market.deleteConfirm")}</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setConfirming(false)} className={secondaryButtonClass}>
              {t("common.cancel")}
            </button>
            <button type="button" disabled={busy} onClick={() => void remove()} className={`${primaryButtonClass} !bg-[var(--danger)]`}>
              {t("common.delete")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
