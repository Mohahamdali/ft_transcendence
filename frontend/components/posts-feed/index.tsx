"use client";

import type { CurrentUser } from "@/lib/api";
import { ImageIcon } from "@/components/icons";
import { Avatar } from "@/components/ui";
import { PostCard } from "./post-card";
import { PostComposer } from "./post-composer";
import { usePostsFeed } from "./use-posts-feed";
import type { Post } from "./types";
import styles from "./posts-feed.module.css";
import { useI18n } from "@/lib/i18n";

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

export function PostsFeed({ user, avatarUrl, isOnline = true }: Props) {
	const feed = usePostsFeed(user);
	const { t } = useI18n();

	function toggleReactionPicker(postId: number) {
		feed.setOpenReactionPostId((current) =>
			current === postId ? null : postId,
		);
	}

	function renderPost(post: Post) {
		const comments = feed.commentsByPost[post.id] ?? [];

		return (
			<PostCard
				key={post.id}
				post={post}
				user={user}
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
		<section className={styles.feed}>
			<header className={styles.pageHeader}>
				<div>
					<p className={styles.eyebrow}>{t("posts.shareCommunity")}</p>
					<h1 className={styles.title}>{t("posts.feed")}</h1>
					<p className={styles.description}>
						{t("posts.feedDescription")}
					</p>
				</div>
				<div className={styles.feedBadge} aria-hidden="true">
					<ImageIcon className="h-6 w-6" />
				</div>
			</header>

			<div className={styles.feedLayout}>
				<aside className={styles.sidebar}>
					<section className={styles.profileCard} aria-label={t("posts.yourProfile")}>
						<div className={styles.profileAccent} />
						<div className="relative inline-block">
							<Avatar name={user.username} src={avatarUrl} className={styles.profileAvatar} />
							<span
								title={isOnline ? t("common.online") : t("common.offline")}
								className={`absolute bottom-0.5 end-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-white ${
									isOnline ? "bg-emerald-500" : "bg-slate-400"
								}`}
							/>
						</div>
						<p className={styles.profileName}>{user.username}</p>
						<p className={styles.profileHandle}>{t("posts.yourSpace")}</p>
						<div className={styles.profileDivider} />
						<p className={styles.profileMessage}>
							{t("posts.profileMessage")}
						</p>
					</section>

					<section className={styles.tipsCard}>
						<p className={styles.tipsTitle}>{t("posts.inspiration")}</p>
						<p className={styles.tip}>
							<span aria-hidden="true">01</span>
							{t("posts.tipOne")}
						</p>
						<p className={styles.tip}>
							<span aria-hidden="true">02</span>
							{t("posts.tipTwo")}
						</p>
						<p className={styles.tip}>
							<span aria-hidden="true">03</span>
							{t("posts.tipThree")}
						</p>
					</section>
				</aside>

				<div className={styles.feedColumn}>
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
						<section className={styles.postsSection} aria-label={t("posts.recent")}>
							<header className={styles.postsHeading}>
								<div>
									<h2>{t("posts.recent")}</h2>
									<p>{t("posts.communityLatest")}</p>
								</div>
								<span className={styles.postCount}>
									{t("posts.showing", { count: feed.posts.length })}
								</span>
							</header>

							<div className={styles.postsList}>{feed.posts.map(renderPost)}</div>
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
		</section>
	);
}
