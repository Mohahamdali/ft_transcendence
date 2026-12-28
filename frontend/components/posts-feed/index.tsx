"use client";

import { useEffect, useRef, useState } from "react";
import type { CurrentUser } from "@/lib/api";
import { ArrowUpIcon, BookmarkIcon, ImageIcon, UsersIcon } from "@/components/icons";
import { PostCard } from "./post-card";
import { PostComposer } from "./post-composer";
import { usePostsFeed } from "./use-posts-feed";
import type { FeedFilter, Post } from "./types";
import styles from "./posts-feed.module.css";
import { useI18n } from "@/lib/i18n";
import { useCurrentAvatar } from "@/components/use-current-avatar";

type Props = {
	user: CurrentUser;
	avatarUrl?: string | null;
	isOnline?: boolean;
};

export function LoadingPosts() {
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

const EMPTY_FEED = {
	all: { icon: ImageIcon, title: "profile.yourFeedStarting", hint: "profile.emptyFeedHint" },
	friends: { icon: UsersIcon, title: "posts.emptyFriends", hint: "posts.emptyFriendsHint" },
	saved: { icon: BookmarkIcon, title: "posts.emptySaved", hint: "posts.emptySavedHint" },
};
const FILTERS: FeedFilter[] = ["all", "friends", "saved"];

function EmptyFeed({ filter }: { filter: FeedFilter }) {
	const { t } = useI18n();
	const { icon: Icon, title, hint } = EMPTY_FEED[filter];
	return (
		<div className={styles.emptyState}>
			<div className={styles.emptyStateIcon} aria-hidden="true">
				<Icon className="h-7 w-7" />
			</div>
			<h3>{t(title)}</h3>
			<p>{t(hint)}</p>
		</div>
	);
}

type Feed = ReturnType<typeof usePostsFeed>;

export function FeedPostCard({
	feed,
	post,
	user,
	avatarUrl,
}: {
	feed: Feed;
	post: Post;
	user: CurrentUser;
	avatarUrl?: string | null;
}) {
	function toggleReactionPicker(postId: number) {
		feed.setOpenReactionPostId((current) => (current === postId ? null : postId));
	}

	const comments = feed.commentsByPost[post.id] ?? [];

	return (
		<PostCard
			post={post}
			user={user}
			avatarUrl={avatarUrl}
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
			onReply={(parentId, content) => feed.publishReply(post.id, parentId, content)}
			onLikeComment={(comment) => void feed.toggleCommentLike(post.id, comment)}
			onToggleSaved={() => void feed.toggleSaved(post)}
		/>
	);
}

export function PostsFeed({ user, avatarUrl, isOnline = true }: Props) {
	const [filter, setFilter] = useState<FeedFilter>("all");
	const [hasNewPosts, setHasNewPosts] = useState(false);
	const feed = usePostsFeed(user, { filter });
	const currentAvatarUrl = useCurrentAvatar(avatarUrl);
	const { t } = useI18n();
	const sentinelRef = useRef<HTMLDivElement>(null);
	const loadMoreRef = useRef(feed.loadMorePosts);
	loadMoreRef.current = feed.loadMorePosts;
	// After a failed request, wait for the button instead of retrying in a loop.
	const canAutoLoad = Boolean(
		feed.nextPageUrl && !feed.loadingMore && !feed.loadingPosts && !feed.error,
	);

	useEffect(() => {
		const sentinel = sentinelRef.current;
		if (!sentinel || !canAutoLoad) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) void loadMoreRef.current();
			},
			{ rootMargin: "600px" },
		);
		observer.observe(sentinel);
		return () => observer.disconnect();
	}, [canAutoLoad]);

	useEffect(() => {
		const onNotification = (event: Event) => {
			const detail = (event as CustomEvent<{ event_type?: string }>).detail;
			if (detail?.event_type === "post_created") setHasNewPosts(true);
		};
		window.addEventListener("notification-received", onNotification);
		return () => window.removeEventListener("notification-received", onNotification);
	}, []);

	function selectFilter(next: FeedFilter) {
		setFilter(next);
		if (next !== "saved") setHasNewPosts(false);
	}

	function showNewPosts() {
		setHasNewPosts(false);
		feed.reload();
		window.scrollTo({ top: 0, behavior: "smooth" });
	}

	return (
		<section className={styles.feed}>
			<h1 className="sr-only">{t("posts.feed")}</h1>

			<div className={styles.tabs} role="group" aria-label={t("posts.tabs")}>
				{FILTERS.map((value) => (
					<button
						key={value}
						type="button"
						aria-pressed={filter === value}
						onClick={() => selectFilter(value)}
						className={styles.tab}
					>
						{t(`posts.tab.${value}`)}
					</button>
				))}
			</div>

			{hasNewPosts && filter !== "saved" && (
				<button type="button" onClick={showNewPosts} className={styles.newPosts}>
					<ArrowUpIcon className="h-4 w-4" />
					{t("posts.newPosts")}
				</button>
			)}

			{filter !== "saved" && <PostComposer
				user={user}
				avatarUrl={avatarUrl}
				isOnline={isOnline}
				content={feed.content}
				files={feed.selectedFiles}
				publishing={feed.publishing}
				uploadProgress={feed.uploadProgress}
				onContentChange={feed.setContent}
				onFilesChange={feed.setSelectedFiles}
				onSubmit={feed.publishPost}
			/>}

			{feed.error && (
				<p role="alert" className={styles.error}>
					{feed.error}
				</p>
			)}

			{feed.loadingPosts ? (
				<LoadingPosts />
			) : feed.posts.length === 0 ? (
				<EmptyFeed filter={filter} />
			) : (
				<div className={styles.postsList} aria-label={t("posts.recent")} role="feed">
					{feed.posts.map((post) => (
						<FeedPostCard
							key={post.id}
							feed={feed}
							post={post}
							user={user}
							avatarUrl={currentAvatarUrl}
						/>
					))}
				</div>
			)}

			{feed.nextPageUrl && (
				<div className={styles.loadMore} ref={sentinelRef}>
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
		</section>
	);
}
