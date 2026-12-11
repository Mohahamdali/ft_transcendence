"use client";

import type { CurrentUser } from "@/lib/api";
import { ImageIcon } from "@/components/icons";
import { PostCard } from "./post-card";
import { PostComposer } from "./post-composer";
import { usePostsFeed } from "./use-posts-feed";
import type { Post } from "./types";
import styles from "./posts-feed.module.css";
import { useI18n } from "@/lib/i18n";
import { useCurrentAvatar } from "@/components/use-current-avatar";

type Props = {
	user: CurrentUser;
	avatarUrl?: string | null;
	isOnline?: boolean;
};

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

function EmptyFeed() {
	const { t } = useI18n();
	return (
		<div className={styles.emptyState}>
			<div className={styles.emptyStateIcon} aria-hidden="true">
				<ImageIcon className="h-7 w-7" />
			</div>
			<h3>{t("profile.yourFeedStarting")}</h3>
			<p>{t("profile.emptyFeedHint")}</p>
		</div>
	);
}

type Feed = ReturnType<typeof usePostsFeed>;

/** One post wired to the shared feed state; used by the feed and the single post page. */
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
		/>
	);
}

export function PostsFeed({ user, avatarUrl, isOnline = true }: Props) {
	const feed = usePostsFeed(user);
	const currentAvatarUrl = useCurrentAvatar(avatarUrl);
	const { t } = useI18n();

	return (
		<section className={styles.feed}>
			<h1 className="sr-only">{t("posts.feed")}</h1>

			<PostComposer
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
			/>

			{feed.error && (
				<p role="alert" className={styles.error}>
					{feed.error}
				</p>
			)}

			{feed.loadingPosts ? (
				<LoadingPosts />
			) : feed.posts.length === 0 ? (
				<EmptyFeed />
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
		</section>
	);
}
