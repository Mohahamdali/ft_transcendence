"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import { useFriends } from "@/components/friends/FriendsProvider";
import { useCurrentAvatar } from "@/components/use-current-avatar";
import { useCall } from "@/components/calls/call-provider";
import { CameraIcon, MessageCircleIcon, PhoneIcon, SettingsIcon, VideoIcon } from "@/components/icons";
import { FeedPostCard, LoadingPosts } from "@/components/posts-feed";
import { PostComposer } from "@/components/posts-feed/post-composer";
import styles from "@/components/posts-feed/posts-feed.module.css";
import { usePostsFeed } from "@/components/posts-feed/use-posts-feed";
import { AboutCard, FriendGrid, PhotoGrid, ProfileCard, ShopTab } from "@/components/profile/profile-sections";
import {
  Avatar,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";
import type { CurrentUser } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import {
  PROFILE_CHANGED_EVENT,
  avatarSrc,
  displayName,
  fetchUserFriends,
  fetchUserPhotos,
  type Profile,
  type UserFriend,
  type UserPhoto,
} from "@/lib/profile";

type Tab = "posts" | "photos" | "friends" | "shop";
const TABS: { value: Tab; key: string }[] = [
  { value: "posts", key: "profile.posts" },
  { value: "photos", key: "profile.photos" },
  { value: "friends", key: "navigation.friends" },
  { value: "shop", key: "navigation.marketplace" },
];
const iconButtonClass = `${secondaryButtonClass} h-11 w-11 shrink-0 !rounded-full !p-0`;

export function ProfileView({
  profile,
  feedUser,
}: {
  profile: Profile;
  feedUser: CurrentUser;
}) {
  const {
    currentUser,
    friends: myFriends,
    invitations,
    sentIds,
    sentRequests,
    getUser,
    sendRequest,
    acceptRequest,
    rejectRequest,
    cancelRequest,
    removeFriend,
    error: friendsError,
  } = useFriends();

  const isMe = (currentUser?.id ?? String(feedUser.id)) === String(profile.user_id);
  const isFriend = myFriends.some(
    (friend) => friend.id === String(profile.user_id)
  );
  const pendingSentRequest = sentRequests.find(
    (req) => req.person.id === String(profile.user_id)
  );
  const pendingIncomingRequest = invitations.find(
    (request) => request.person.id === String(profile.user_id)
  );
  const [tab, setTab] = useState<Tab>("posts");
  const { start: startCall, busy: inCall } = useCall();
  const requestSent = sentIds.includes(String(profile.user_id));
  const { t, locale } = useI18n();

  const feed = usePostsFeed(feedUser, {
    authorId: profile.user_id,
    authorUsername: profile.username,
  });
  const profilePosts = useMemo(
    () => feed.posts.filter((post) => post.author === profile.username),
    [feed.posts, profile.username],
  );

  const [profileFriends, setProfileFriends] = useState<UserFriend[]>([]);
  const [friendsCount, setFriendsCount] = useState(0);
  const [mutualCount, setMutualCount] = useState(0);

  const [photos, setPhotos] = useState<UserPhoto[]>([]);

  const fallbackPhotos = useMemo<UserPhoto[]>(
    () =>
      profilePosts.flatMap((post) =>
        post.attachments.filter((attachment) =>
          attachment.file_type.startsWith("image/")
        )
      ),
    [profilePosts]
  );

  const loadFriends = useCallback(async () => {
    try {
      const data = await fetchUserFriends(profile.user_id);
      setProfileFriends(data.friends);
      setFriendsCount(data.friends_count);
      setMutualCount(data.mutual_count);
    } catch {
      if (isMe) {
        setProfileFriends(
          myFriends.map((friend) => ({
            id: Number(friend.id),
            username: friend.name,
            avatar: friend.avatar,
            mutual_count: 0,
          }))
        );
        setFriendsCount(myFriends.length);
        setMutualCount(myFriends.length);
      } else {
        setProfileFriends([]);
        setFriendsCount(0);
        setMutualCount(0);
      }
    }
  }, [profile.user_id, isMe, myFriends]);

  const [liveAvatar, setLiveAvatar] = useState<string | null>(avatarSrc(profile.avatar));
  const [liveIsOnline, setLiveIsOnline] = useState<boolean | null>(profile.is_online ?? null);

  useEffect(() => {
    setLiveAvatar(avatarSrc(profile.avatar));
  }, [profile.avatar]);

  useEffect(() => {
    setLiveIsOnline(profile.is_online ?? null);
  }, [profile.is_online]);

  useEffect(() => {
    const user = getUser(String(profile.user_id));
    if ((isMe || isFriend) && typeof user?.isOnline === "boolean") {
      setLiveIsOnline(user.isOnline);
    }
  }, [getUser, isFriend, isMe, profile.user_id]);

  useEffect(() => {
    const onProfileChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; avatar?: string | null }>).detail;
      if (!detail?.userId) return;
      const rawAvatar = avatarSrc(detail.avatar);
      const nextAvatar = rawAvatar
        ? `${rawAvatar}${rawAvatar.includes("?") ? "&" : "?"}v=${Date.now()}`
        : null;
      if (detail.userId === String(profile.user_id)) {
        setLiveAvatar(nextAvatar);
      }
      setProfileFriends((prev) =>
        prev.map((f) => (String(f.id) === detail.userId ? { ...f, avatar: nextAvatar } : f))
      );
    };
    window.addEventListener(PROFILE_CHANGED_EVENT, onProfileChanged);
    const onUserStatusChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; isOnline?: boolean }>).detail;
      if (!detail?.userId) return;
      if ((isMe || isFriend) && detail.userId === String(profile.user_id)) {
        setLiveIsOnline(Boolean(detail.isOnline));
      }
      setProfileFriends((prev) =>
        prev.map((f) =>
          String(f.id) === detail.userId && f.is_online !== null && f.is_online !== undefined
            ? { ...f, is_online: Boolean(detail.isOnline) }
            : f
        )
      );
    };
    window.addEventListener("user-status-changed", onUserStatusChanged);
    return () => {
      window.removeEventListener(PROFILE_CHANGED_EVENT, onProfileChanged);
      window.removeEventListener("user-status-changed", onUserStatusChanged);
    };
  }, [profile.user_id, isFriend, isMe]);

  useEffect(() => {
    void loadFriends();
  }, [loadFriends]);

  const postsPhotoKey = useMemo(
    () =>
      profilePosts
        .map(
          (post) =>
            `${post.id}:${post.attachments.map((att) => att.id).join(",")}`
        )
        .join("|"),
    [profilePosts]
  );

  useEffect(() => {
    let active = true;

    async function loadPhotos() {
      try {
        const data = await fetchUserPhotos(profile.user_id);
        if (active) {
          setPhotos(data);
        }
      } catch {
        if (active) {
          setPhotos(fallbackPhotos);
        }
      }
    }

    void loadPhotos();

    return () => {
      active = false;
    };
  }, [profile.user_id, postsPhotoKey, fallbackPhotos]);

  const avatar = avatarSrc(profile.avatar);
  const currentUserAvatar = useCurrentAvatar(isMe ? avatar : undefined);
  const cover = avatarSrc(profile.cover);
  const birthDate = profile.date_of_birth
    ? new Date(`${profile.date_of_birth}T00:00:00`).toLocaleDateString(locale)
    : null;

  const userId = String(profile.user_id);
  const seeAll = (target: Tab) => (
    <button type="button" onClick={() => setTab(target)} className="text-sm font-semibold text-brand-600 hover:underline">
      {t("profile.seeAll")}
    </button>
  );

  const actions = isMe ? (
    <>
      <Link href="/profile/edit" className={`${primaryButtonClass} !rounded-full`}>
        {t("profile.edit")}
      </Link>
      <Link href="/settings" aria-label={t("profile.settings")} title={t("profile.settings")} className={iconButtonClass}>
        <SettingsIcon />
      </Link>
    </>
  ) : (
    <>
      {isFriend ? (
        <button
          type="button"
          onClick={() => void removeFriend(userId)}
          className={`${secondaryButtonClass} !rounded-full hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
        >
          {t("profile.removeFriend")}
        </button>
      ) : pendingIncomingRequest ? (
        <>
          <button
            type="button"
            onClick={() => void acceptRequest(pendingIncomingRequest.requestId)}
            className={`${primaryButtonClass} !rounded-full`}
          >
            {t("profile.confirmRequest")}
          </button>
          <button
            type="button"
            onClick={() => void rejectRequest(pendingIncomingRequest.requestId)}
            className={`${secondaryButtonClass} !rounded-full`}
          >
            {t("common.delete")}
          </button>
        </>
      ) : requestSent && pendingSentRequest ? (
        <button
          type="button"
          onClick={() => void cancelRequest(pendingSentRequest.requestId)}
          className={`${secondaryButtonClass} !rounded-full`}
        >
          {t("profile.cancelRequest")}
        </button>
      ) : (
        <button
          type="button"
          disabled={requestSent}
          onClick={() => void sendRequest(userId)}
          className={`${primaryButtonClass} !rounded-full`}
        >
          {requestSent ? t("profile.cancelRequest") : t("profile.sendRequest")}
        </button>
      )}
      <Link
        href={`/chat?user=${userId}`}
        aria-label={t("profile.sendMessage")}
        title={t("profile.sendMessage")}
        className={iconButtonClass}
      >
        <MessageCircleIcon />
      </Link>
      {isFriend &&
        ([false, true] as const).map((video) => (
          <button
            key={String(video)}
            type="button"
            disabled={inCall}
            onClick={() => startCall({ id: profile.user_id, username: profile.username, avatar: liveAvatar }, video)}
            aria-label={t(video ? "calls.video" : "calls.voice")}
            title={t(video ? "calls.video" : "calls.voice")}
            className={iconButtonClass}
          >
            {video ? <VideoIcon /> : <PhoneIcon />}
          </button>
        ))}
    </>
  );

  return (
    <div className="mx-auto w-full max-w-[66rem] space-y-5">
      {friendsError && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          {friendsError}
        </p>
      )}

      <section className="rise overflow-hidden rounded-[2rem] bg-white shadow-[var(--card-shadow)]">
        <div className="relative h-44 sm:h-72">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="h-full w-full object-cover" />
          ) : (
            <Image
              src="/connecta-hero.jpg"
              alt=""
              fill
              priority
              sizes="(min-width: 1024px) 1056px, 100vw"
              className="object-cover"
            />
          )}
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/25 to-transparent" />
          {isMe && (
            <Link
              href="/profile/edit"
              className="absolute end-4 top-4 flex items-center gap-2 rounded-full bg-black/45 px-4 py-2 text-sm font-medium text-white backdrop-blur-md transition hover:bg-black/60"
            >
              <CameraIcon className="h-4 w-4" />
              {t("profile.changeCover")}
            </Link>
          )}
        </div>

        <div className="px-5 pb-5 sm:px-8 sm:pb-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="relative -mt-16 sm:-mt-20">
              <Avatar name={profile.username} src={liveAvatar} className="relative h-32 w-32 text-5xl !ring-[5px] sm:h-40 sm:w-40" />
              {(isMe || isFriend) && liveIsOnline !== null && (
                <span
                  role="img"
                  aria-label={liveIsOnline ? t("common.online") : t("common.offline")}
                  title={liveIsOnline ? t("common.online") : t("common.offline")}
                  className={`absolute bottom-2 end-2 h-6 w-6 rounded-full ring-4 ring-white sm:bottom-3 sm:end-3 ${
                    liveIsOnline ? "bg-emerald-500" : "bg-slate-400"
                  }`}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          </div>

          <h1 className="mt-4 break-words text-3xl font-bold tracking-tight sm:text-4xl">
            <bdi>{displayName(profile)}</bdi>
          </h1>
          <p className="mt-0.5 text-slate-500">
            <bdi>@{profile.username}</bdi>
          </p>
          {profile.bio && (
            <p className="mt-3 max-w-2xl whitespace-pre-wrap break-words text-[17px] leading-relaxed">
              <bdi>{profile.bio}</bdi>
            </p>
          )}
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[15px] text-slate-500">
            {(
              [
                [profile.posts_count ?? 0, "profile.stat.posts"],
                [friendsCount, "profile.stat.friends"],
                ...(isMe || !mutualCount ? [] : [[mutualCount, "profile.stat.mutual"]]),
              ] as [number, string][]
            ).map(([count, label]) => (
              <span key={label}>
                <strong className="font-semibold text-brand-900">{count.toLocaleString(locale)}</strong> {t(label, { count })}
              </span>
            ))}
          </p>
        </div>

        <div className="flex gap-6 overflow-x-auto border-t border-[var(--hairline)] px-5 sm:px-8" role="tablist" aria-label={profile.username}>
          {TABS.map(({ value, key }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className="shrink-0 border-b-2 border-transparent py-3.5 text-[15px] font-semibold text-slate-500 transition hover:text-brand-900 aria-selected:border-brand-600 aria-selected:text-brand-600"
            >
              {t(key)}
            </button>
          ))}
        </div>
      </section>

      {tab === "photos" && (
        <ProfileCard title={t("profile.photos")}>
          <PhotoGrid photos={photos} wide />
        </ProfileCard>
      )}
      {tab === "friends" && (
        <ProfileCard title={t("navigation.friends")}>
          <FriendGrid friends={profileFriends} wide />
        </ProfileCard>
      )}
      {tab === "shop" && <ShopTab userId={profile.user_id} />}

      {tab === "posts" && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <aside className="space-y-5 lg:sticky lg:top-24">
            <AboutCard profile={profile} birthDate={birthDate} />
            {photos.length > 0 && (
              <ProfileCard title={t("profile.photos")} action={seeAll("photos")}>
                <PhotoGrid photos={photos.slice(0, 9)} />
              </ProfileCard>
            )}
            {profileFriends.length > 0 && (
              <ProfileCard title={t("navigation.friends")} action={seeAll("friends")}>
                <FriendGrid friends={profileFriends.slice(0, 6)} />
              </ProfileCard>
            )}
          </aside>

          <div className={styles.feedColumn}>
            {isMe && (
              <PostComposer
                user={feedUser}
                avatarUrl={liveAvatar}
                content={feed.content}
                files={feed.selectedFiles}
                publishing={feed.publishing}
                uploadProgress={feed.uploadProgress}
                onContentChange={feed.setContent}
                onFilesChange={feed.setSelectedFiles}
                onSubmit={feed.publishPost}
              />
            )}
            {feed.error && (
              <p role="alert" className={styles.error}>
                {feed.error}
              </p>
            )}
            {feed.loadingPosts ? (
              <LoadingPosts />
            ) : profilePosts.length === 0 ? (
              <div className="rounded-3xl bg-white px-6 py-12 text-center shadow-[var(--card-shadow)]">
                <h2 className="font-semibold">{t(isMe ? "profile.yourFeedStarting" : "profile.noPosts")}</h2>
                <p className="mt-1 text-slate-500">
                  {isMe ? t("profile.emptyFeedHint") : t("profile.userNoPosts", { username: profile.username })}
                </p>
              </div>
            ) : (
              <section className={styles.postsList} aria-label={t("profile.posts")}>
                {profilePosts.map((post) => (
                  <FeedPostCard key={post.id} feed={feed} post={post} user={feedUser} avatarUrl={currentUserAvatar} />
                ))}
              </section>
            )}
            {feed.nextPageUrl && (
              <div className={styles.loadMore}>
                <button type="button" onClick={feed.loadMorePosts} disabled={feed.loadingMore} className={styles.loadMoreButton}>
                  {t(feed.loadingMore ? "posts.loadingMore" : "posts.loadMore")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
