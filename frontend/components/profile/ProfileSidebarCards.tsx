"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarIcon,
  FileTextIcon,
  ImageIcon,
  MapPinIcon,
  UsersIcon,
  XIcon,
} from "@/components/icons";
import {
  avatarSrc,
  type Profile,
  type UserFriend,
  type UserPhoto,
} from "@/lib/profile";

const sidebarCardClass =
  "rounded-[1.15rem] border border-[#e5e9f1] bg-white p-5 shadow-[0_10px_28px_rgb(24_39_75_/_0.05)]";

export function ProfileIntroCard({
  profile,
  birthDate,
}: {
  profile: Profile;
  birthDate: string | null;
}) {
  return (
    <section className={sidebarCardClass} aria-label="Personal details">
      <h2 className="text-[1.05rem] font-bold text-[#202b40]">
        Personal details
      </h2>

      <div className="mt-4 space-y-4">
        <div className="flex items-start gap-3">
          <span
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f4f6fb] text-[#8791a2]"
            aria-hidden="true"
          >
            <FileTextIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#8791a2]">Biographie</p>
            <p className="mt-0.5 break-words text-sm leading-relaxed text-[#344054]">
              {profile.bio || "Aucune biographie renseignée."}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <span
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f4f6fb] text-[#8791a2]"
            aria-hidden="true"
          >
            <CalendarIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#8791a2]">
              Date de naissance
            </p>
            <p className="mt-0.5 text-sm text-[#344054]">
              {birthDate || "Non renseignée"}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <span
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f4f6fb] text-[#8791a2]"
            aria-hidden="true"
          >
            <MapPinIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#8791a2]">Localisation</p>
            <p className="mt-0.5 break-words text-sm text-[#344054]">
              {profile.location || "Non renseignée"}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ProfileFriendsCard({
  friends,
  friendsCount,
  mutualCount,
  isMe,
  loading,
}: {
  friends: UserFriend[];
  friendsCount: number;
  mutualCount: number;
  isMe: boolean;
  loading: boolean;
}) {
  const [showAllModal, setShowAllModal] = useState(false);
  const previewFriends = friends.slice(0, 9);

  const subtitle = isMe
    ? `${friendsCount} ${friendsCount === 1 ? "friend" : "friends"}`
    : `${friendsCount} ${friendsCount === 1 ? "friend" : "friends"} · ${mutualCount} mutual`;

  return (
    <>
      <section className={sidebarCardClass} aria-label="Friends">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[1.05rem] font-bold text-[#202b40]">Friends</h2>
            <p className="mt-0.5 text-xs text-[#8791a2]">{subtitle}</p>
          </div>

          {isMe ? (
            <Link
              href="/friends"
              className="shrink-0 text-sm font-semibold text-[#3457c5] transition hover:text-[#2948a7] hover:underline"
            >
              See all friends
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setShowAllModal(true)}
              className="shrink-0 cursor-pointer text-sm font-semibold text-[#3457c5] transition hover:text-[#2948a7] hover:underline"
            >
              See all friends
            </button>
          )}
        </div>

        {loading ? (
          <div className="mt-4 grid grid-cols-3 gap-3" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div key={item} className="space-y-1.5">
                <div className="aspect-square w-full animate-pulse rounded-xl bg-[#eef1f6]" />
                <div className="h-3 w-3/4 animate-pulse rounded bg-[#eef1f6]" />
              </div>
            ))}
          </div>
        ) : previewFriends.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#cfd7e6] bg-[#fafbff] px-4 py-6 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf1ff] text-[#526bc0]">
              <UsersIcon className="h-5 w-5" />
            </span>
            <p className="mt-2 text-xs text-[#7a8495]">No friends to display yet.</p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-3 gap-3">
            {previewFriends.map((friend) => {
              const src = avatarSrc(friend.avatar);
              return (
                <Link
                  key={friend.id}
                  href={`/profile/${friend.id}`}
                  className="group block min-w-0"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-xl bg-brand-100">
                    {src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={src}
                        alt={friend.username}
                        className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <span className="grid h-full w-full place-items-center text-xl font-bold uppercase text-brand-600">
                        {friend.username.slice(0, 1)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 truncate text-xs font-semibold text-[#202b40] transition group-hover:text-[#3457c5]">
                    {friend.username}
                  </p>
                  <p className="truncate text-[11px] text-[#8791a2]">
                    {friend.mutual_count} mutual{" "}
                    {friend.mutual_count === 1 ? "friend" : "friends"}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {showAllModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="All friends"
          className="fixed inset-0 z-50 flex items-center justify-center bg-brand-900/40 p-4 backdrop-blur-xs"
          onClick={() => setShowAllModal(false)}
        >
          <div
            className="max-h-[80vh] w-full max-w-lg overflow-hidden rounded-2xl border border-[#e5e9f1] bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#edf0f5] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#202b40]">Friends</h3>
                <p className="text-xs text-[#8791a2]">{subtitle}</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowAllModal(false)}
                className="rounded-lg p-1.5 text-[#68758a] transition hover:bg-[#f0f3f8] hover:text-[#202b40]"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[62vh] overflow-y-auto p-5">
              {friends.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#7a8495]">
                  No friends to display yet.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {friends.map((friend) => {
                    const src = avatarSrc(friend.avatar);
                    return (
                      <Link
                        key={friend.id}
                        href={`/profile/${friend.id}`}
                        onClick={() => setShowAllModal(false)}
                        className="group block min-w-0 rounded-xl border border-[#edf0f5] p-2 transition hover:border-[#cbd6ef] hover:bg-[#f8faff]"
                      >
                        <div className="aspect-square w-full overflow-hidden rounded-lg bg-brand-100">
                          {src ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={src}
                              alt={friend.username}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="grid h-full w-full place-items-center text-xl font-bold uppercase text-brand-600">
                              {friend.username.slice(0, 1)}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 truncate text-xs font-semibold text-[#202b40] group-hover:text-[#3457c5]">
                          {friend.username}
                        </p>
                        <p className="truncate text-[11px] text-[#8791a2]">
                          {friend.mutual_count} mutual{" "}
                          {friend.mutual_count === 1 ? "friend" : "friends"}
                        </p>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function ProfilePhotosCard({
  photos,
  loading,
}: {
  photos: UserPhoto[];
  loading: boolean;
}) {
  const [showAllModal, setShowAllModal] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<UserPhoto | null>(null);
  const previewPhotos = photos.slice(0, 9);

  return (
    <>
      <section className={sidebarCardClass} aria-label="Photos">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[1.05rem] font-bold text-[#202b40]">Photos</h2>
          <button
            type="button"
            onClick={() => setShowAllModal(true)}
            className="shrink-0 cursor-pointer text-sm font-semibold text-[#3457c5] transition hover:text-[#2948a7] hover:underline"
          >
            See all photos
          </button>
        </div>

        {loading ? (
          <div
            className="mt-4 grid grid-cols-3 gap-1 overflow-hidden rounded-xl"
            aria-hidden="true"
          >
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="aspect-square w-full animate-pulse bg-[#eef1f6]"
              />
            ))}
          </div>
        ) : previewPhotos.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#cfd7e6] bg-[#fafbff] px-4 py-6 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf1ff] text-[#526bc0]">
              <ImageIcon className="h-5 w-5" />
            </span>
            <p className="mt-2 text-xs text-[#7a8495]">No photos shared yet.</p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-3 gap-1 overflow-hidden rounded-xl">
            {previewPhotos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setSelectedPhoto(photo)}
                className="group relative aspect-square w-full cursor-pointer overflow-hidden bg-[#f3f4f6] focus-visible:z-10"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={avatarSrc(photo.url) ?? photo.url}
                  alt={photo.file_name}
                  className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03] group-hover:opacity-95"
                />
              </button>
            ))}
          </div>
        )}
      </section>

      {showAllModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="All photos"
          className="fixed inset-0 z-50 flex items-center justify-center bg-brand-900/40 p-4 backdrop-blur-xs"
          onClick={() => setShowAllModal(false)}
        >
          <div
            className="max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-[#e5e9f1] bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#edf0f5] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-[#202b40]">Photos</h3>
                <p className="text-xs text-[#8791a2]">
                  {photos.length} {photos.length === 1 ? "photo" : "photos"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowAllModal(false)}
                className="rounded-lg p-1.5 text-[#68758a] transition hover:bg-[#f0f3f8] hover:text-[#202b40]"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-5">
              {photos.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#7a8495]">
                  No photos shared yet.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-xl">
                  {photos.map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => {
                        setShowAllModal(false);
                        setSelectedPhoto(photo);
                      }}
                      className="group aspect-square w-full cursor-pointer overflow-hidden bg-[#f3f4f6]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={avatarSrc(photo.url) ?? photo.url}
                        alt={photo.file_name}
                        className="h-full w-full object-cover transition duration-200 group-hover:opacity-90"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {selectedPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedPhoto.file_name}
          className="fixed inset-0 z-50 flex items-center justify-center bg-brand-900/70 p-4 backdrop-blur-xs"
          onClick={() => setSelectedPhoto(null)}
        >
          <div
            className="relative max-h-[88vh] max-w-3xl overflow-hidden rounded-2xl bg-white p-2 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close photo"
              onClick={() => setSelectedPhoto(null)}
              className="absolute right-4 top-4 z-10 rounded-full bg-white/90 p-1.5 text-[#202b40] shadow transition hover:bg-white"
            >
              <XIcon className="h-5 w-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={avatarSrc(selectedPhoto.url) ?? selectedPhoto.url}
              alt={selectedPhoto.file_name}
              className="max-h-[82vh] w-auto rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}

