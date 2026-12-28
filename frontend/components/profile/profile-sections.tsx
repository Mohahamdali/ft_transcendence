"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { CalendarIcon, ImageIcon, MapPinIcon, UserIcon } from "@/components/icons";
import { ListingGrid } from "@/components/marketplace/listing-grid";
import type { Listing } from "@/components/marketplace/types";
import { Lightbox } from "@/components/posts-feed/lightbox";
import { EmptyNote } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { avatarSrc, type Profile, type UserFriend, type UserPhoto } from "@/lib/profile";
import { useApi } from "@/lib/use-api";

export function ProfileCard({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-5 shadow-[var(--card-shadow)]">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function AboutCard({ profile, birthDate }: { profile: Profile; birthDate: string | null }) {
  const { t, locale } = useI18n();
  const joined = profile.date_joined
    ? new Date(profile.date_joined).toLocaleDateString(locale, { month: "long", year: "numeric" })
    : null;
  const rows = [
    { icon: MapPinIcon, label: t("profile.location"), value: profile.location },
    { icon: CalendarIcon, label: t("profile.birthDate"), value: birthDate },
    { icon: UserIcon, label: t("settings.memberSince"), value: joined },
  ].filter((row) => row.value);

  return (
    <ProfileCard title={t("profile.about")}>
      <dl className="space-y-3">
        {rows.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center gap-3">
            <Icon className="h-5 w-5 shrink-0 text-slate-500" />
            <div className="min-w-0">
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="break-words text-[15px]">{value}</dd>
            </div>
          </div>
        ))}
      </dl>
      {profile.details_hidden && <p className="mt-3 text-sm text-slate-500">{t("profile.detailsHidden")}</p>}
    </ProfileCard>
  );
}

export function FriendGrid({ friends, wide = false }: { friends: UserFriend[]; wide?: boolean }) {
  const { t } = useI18n();
  if (!friends.length) return <EmptyNote>{t("friends.noFriendsDisplay")}</EmptyNote>;
  return (
    <ul className={`grid grid-cols-3 gap-3 ${wide ? "sm:grid-cols-4 lg:grid-cols-6" : ""}`}>
      {friends.map((friend) => {
        const src = avatarSrc(friend.avatar);
        return (
          <li key={friend.id} className="min-w-0">
            <Link href={`/profile/${friend.id}`} className="group block text-center">
              <span className="relative block aspect-square overflow-hidden rounded-2xl bg-brand-100">
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={src}
                    alt=""
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                ) : (
                  <span className="grid h-full place-items-center text-2xl font-bold uppercase text-brand-600">
                    {friend.username.slice(0, 1)}
                  </span>
                )}
                {friend.is_online && (
                  <span className="absolute bottom-2 end-2 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
                )}
              </span>
              <span className="mt-1.5 block truncate text-sm font-medium">{friend.username}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function PhotoGrid({ photos, wide = false }: { photos: UserPhoto[]; wide?: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(null);
  if (!photos.length) return <EmptyNote>{t("profile.noPhotos")}</EmptyNote>;
  return (
    <>
      <ul className={`grid grid-cols-3 gap-1.5 overflow-hidden rounded-2xl ${wide ? "sm:grid-cols-4" : ""}`}>
        {photos.map((photo, index) => (
          <li key={photo.id}>
            <button
              type="button"
              onClick={() => setOpen(index)}
              aria-label={photo.file_name}
              className="block aspect-square w-full overflow-hidden bg-[var(--fill)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={avatarSrc(photo.url) ?? photo.url}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover transition duration-300 hover:scale-105"
              />
            </button>
          </li>
        ))}
      </ul>
      {open !== null && (
        <Lightbox images={photos} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} />
      )}
    </>
  );
}

export function ShopTab({ userId }: { userId: number }) {
  const { t } = useI18n();
  const { data, loading } = useApi<{ results: Listing[] }>(`/api/marketplace/?seller=${userId}`);
  if (loading && !data) return <p className="p-6 text-center text-slate-500">{t("common.loading")}</p>;
  if (!data?.results.length) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl bg-white py-12 text-slate-500 shadow-[var(--card-shadow)]">
        <ImageIcon className="h-8 w-8" />
        {t("market.emptyMine")}
      </div>
    );
  }
  return <ListingGrid listings={data.results} />;
}
