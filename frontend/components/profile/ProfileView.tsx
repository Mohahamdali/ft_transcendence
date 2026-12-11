"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import { useFriends } from "@/components/friends/FriendsProvider";
import { ImageIcon, MessageCircleIcon } from "@/components/icons";
import { PostCard } from "@/components/posts-feed/post-card";
import { PostComposer } from "@/components/posts-feed/post-composer";
import styles from "@/components/posts-feed/posts-feed.module.css";
import type { Post } from "@/components/posts-feed/types";
import { usePostsFeed } from "@/components/posts-feed/use-posts-feed";
import {
  ProfileFriendsCard,
  ProfileIntroCard,
  ProfilePhotosCard,
} from "@/components/profile/ProfileSidebarCards";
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
  fetchUserFriends,
  fetchUserPhotos,
  type Profile,
  type UserFriend,
  type UserPhoto,
} from "@/lib/profile";

function LoadingPosts() {
  const { t } = useI18n();
  return (
    <div className={styles.postsList} role="status" aria-label={t("posts.loading")}>
      {[0, 1, 2].map((item) => (
        <div className={styles.postSkeleton} key={item} aria-hidden="true">
          <span className={styles.skeletonAvatar} />
          <span className={styles.skeletonLines} />
          <span className={styles.skeletonBlock} />
        </div>
      ))}
    </div>
  );
}

function EmptyUserPosts({
  isMe,
  username,
}: {
  isMe: boolean;
  username: string;
}) {
  const { t } = useI18n();
  return (
    <div className={styles.emptyState}>
      <div className={styles.emptyStateIcon} aria-hidden="true">
        <ImageIcon className="h-7 w-7" />
      </div>
      <h3>{isMe ? t("profile.yourFeedStarting") : t("profile.noPosts")}</h3>
      <p>
        {isMe
          ? t("profile.emptyFeedHint")
          : t("profile.userNoPosts", { username })}
      </p>
    </div>
  );
}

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
  const [loadingProfileFriends, setLoadingProfileFriends] = useState(true);

  const [photos, setPhotos] = useState<UserPhoto[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(true);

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
    setLoadingProfileFriends(true);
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
    } finally {
      setLoadingProfileFriends(false);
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
      } finally {
        if (active) {
          setLoadingPhotos(false);
        }
      }
    }

    void loadPhotos();

    return () => {
      active = false;
    };
  }, [profile.user_id, postsPhotoKey, fallbackPhotos]);

  const avatar = avatarSrc(profile.avatar);
  const cover = avatarSrc(profile.cover);
  const birthDate = profile.date_of_birth
    ? new Date(`${profile.date_of_birth}T00:00:00`).toLocaleDateString(locale)
    : null;

  function toggleReactionPicker(postId: number) {
    feed.setOpenReactionPostId((current) =>
      current === postId ? null : postId
    );
  }

  function renderPost(post: Post) {
    const comments = feed.commentsByPost[post.id] ?? [];

    return (
      <PostCard
        key={post.id}
        post={post}
        user={feedUser}
        editing={feed.editingPostId === post.id}
        editContent={feed.editContent}
        savingEdit={feed.savingEdit}
        deletingPost={feed.deletingPostIds.includes(post.id)}
        liking={feed.likingPostIds.includes(post.id)}
        reactionPickerOpen={feed.openReactionPostId === post.id}
        commentsExpanded={feed.expandedCommentPostIds.includes(post.id)}
        commentsLoading={feed.loadingCommentPostIds.includes(post.id)}
        comments={comments}
        commentContent={feed.commentContentByPost[post.id] ?? ""}
        submittingComment={feed.submittingCommentPostIds.includes(post.id)}
        deletingCommentIds={feed.deletingCommentIds}
        deletingAttachmentIds={feed.deletingAttachmentIds}
        onReaction={feed.toggleReaction}
        onToggleReactionPicker={() => toggleReactionPicker(post.id)}
        onStartEdit={feed.startEditing}
        onEditContentChange={feed.setEditContent}
        onSaveEdit={() => feed.saveEdit(post.id)}
        onCancelEdit={feed.cancelEditing}
        onDeletePost={() => feed.deletePost(post.id)}
        onToggleComments={() => feed.toggleComments(post.id)}
        onCommentContentChange={(value) =>
          feed.setCommentContentByPost((current) => ({
            ...current,
            [post.id]: value,
          }))
        }
        onSubmitComment={(event) => feed.publishComment(event, post.id)}
        onDeleteComment={(commentId) => feed.deleteComment(post.id, commentId)}
        onDeleteAttachment={(attachmentId) => feed.deleteAttachment(post.id, attachmentId)}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-[66rem] space-y-6">
      {friendsError && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200"
        >
          {friendsError}
        </p>
      )}

      {/* Cover + Profile Picture Header (matching home page card design) */}
      <section className="overflow-hidden rounded-3xl bg-white shadow-xl shadow-brand-900/10 ring-1 ring-brand-100">
        <div className="relative h-40 sm:h-48">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <Image
              src="/connecta-hero.jpg"
              alt=""
              fill
              sizes="(min-width: 1024px) 1056px, 100vw"
              className="object-cover"
            />
          )}
        </div>

        <div className="-mt-12 flex flex-col items-center px-6 pb-8 text-center sm:px-8">
          <div className="relative inline-block">
            <Avatar
              name={profile.username}
              src={liveAvatar}
              className="relative h-24 w-24 text-4xl"
            />
            {(isMe || isFriend) && liveIsOnline !== null && liveIsOnline !== undefined && (
              <span
                title={liveIsOnline ? t("common.online") : t("common.offline")}
                className={`absolute bottom-1 end-1 h-4 w-4 rounded-full ring-2 ring-white ${
                  liveIsOnline ? "bg-emerald-500" : "bg-slate-400"
                }`}
              />
            )}
          </div>

          <h1 className="mt-4 text-2xl font-bold text-brand-900">
            {profile.username}
          </h1>

          <p dir="ltr" className="text-sm text-slate-500">@{profile.username}</p>

          <div className="mt-5 flex flex-nowrap items-center justify-center gap-2 sm:gap-3">
            {isMe ? (
              <>
                <Link href="/settings/security" className={`${secondaryButtonClass} whitespace-nowrap`}>
                  {t("profile.settings")}
                </Link>
                <Link href="/profile/edit" className={`${primaryButtonClass} whitespace-nowrap`}>
                  {t("profile.edit")}
                </Link>
              </>
            ) : (
              <>
                {isFriend ? (
                  <button
                    type="button"
                    onClick={() => void removeFriend(String(profile.user_id))}
                    className={`${secondaryButtonClass} whitespace-nowrap hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
                  >
                    {t("profile.removeFriend")}
                  </button>
                ) : pendingIncomingRequest ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void acceptRequest(pendingIncomingRequest.requestId)}
                      className={`${primaryButtonClass} shrink-0 whitespace-nowrap !px-3 text-xs sm:!px-4 sm:text-sm`}
                    >
                      {t("profile.confirmRequest")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void rejectRequest(pendingIncomingRequest.requestId)}
                      className={`${secondaryButtonClass} shrink-0 whitespace-nowrap !px-3 text-xs sm:!px-4 sm:text-sm`}
                    >
                      {t("common.delete")}
                    </button>
                    <Link
                      href={`/chat?user=${profile.user_id}`}
                      aria-label={t("profile.sendMessage")}
                      title={t("profile.sendMessage")}
                      className={`${secondaryButtonClass} h-10 w-10 shrink-0 !p-0`}
                    >
                      <MessageCircleIcon className="h-5 w-5" />
                    </Link>
                  </>
                ) : requestSent && pendingSentRequest ? (
                  <button
                    type="button"
                    onClick={() => void cancelRequest(pendingSentRequest.requestId)}
                    className={`${secondaryButtonClass} whitespace-nowrap hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
                  >
                    {t("profile.cancelRequest")}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={requestSent}
                    onClick={() => void sendRequest(String(profile.user_id))}
                    className={`${primaryButtonClass} whitespace-nowrap`}
                  >
                    {requestSent ? t("profile.cancelRequest") : t("profile.sendRequest")}
                  </button>
                )}
                {!pendingIncomingRequest && (
                  <Link
                    href={`/chat?user=${profile.user_id}`}
                    className={`${primaryButtonClass} whitespace-nowrap`}
                  >
                    {t("profile.sendMessage")}
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Two-column layout: Left = Static Info & Media Previews, Right = Interactive Feed */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[22.5rem_minmax(0,1fr)]">
        {/* Left Column */}
        <aside className="space-y-5 lg:sticky lg:top-5">
          <ProfileIntroCard profile={profile} birthDate={birthDate} />

          <ProfileFriendsCard
            friends={profileFriends}
            friendsCount={friendsCount}
            mutualCount={mutualCount}
            isMe={isMe}
            loading={loadingProfileFriends}
          />

          <ProfilePhotosCard photos={photos} loading={loadingPhotos} />
        </aside>

        {/* Right Column */}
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
            <EmptyUserPosts isMe={isMe} username={profile.username} />
          ) : (
            <section className={styles.postsSection} aria-label={t("profile.posts")}>
              <header className={styles.postsHeading}>
                <div>
                  <h2>{t("profile.posts")}</h2>
                  <p>
                    {isMe
                      ? t("profile.yourPosts")
                      : t("profile.postsBy", { username: profile.username })}
                  </p>
                </div>
                <span className={styles.postCount}>
                {t("profile.showingPosts", { count: profilePosts.length })}
                </span>
              </header>

              <div className={styles.postsList}>
                {profilePosts.map(renderPost)}
              </div>
            </section>
          )}

          {feed.nextPageUrl && (
            <div className={styles.loadMore}>
              <button
                type="button"
                onClick={feed.loadMorePosts}
                disabled={feed.loadingMore}
                className={styles.loadMoreButton}
              >
                {feed.loadingMore ? t("posts.loadingMore") : t("posts.loadMore")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

