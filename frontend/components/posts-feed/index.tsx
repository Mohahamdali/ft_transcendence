"use client";

import type { CurrentUser } from "@/lib/api";
import { ImageIcon } from "@/components/icons";
import { Avatar } from "@/components/ui";
import { PostCard } from "./post-card";
import { PostComposer } from "./post-composer";
import { usePostsFeed } from "./use-posts-feed";
import type { Post } from "./types";
import styles from "./posts-feed.module.css";

type Props = {
	user: CurrentUser;
	avatarUrl?: string | null;
	isOnline?: boolean;
};

function LoadingPosts() {
	return (
		<div className={styles.postsList} role="status" aria-label="Loading posts">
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
	return (
		<div className={styles.emptyState}>
			<div className={styles.emptyStateIcon} aria-hidden="true">
				<ImageIcon className="h-7 w-7" />
			</div>
			<h3>Your feed is just getting started</h3>
			<p>Share a moment or a thought and start the conversation.</p>
		</div>
	);
}

export function PostsFeed({ user, avatarUrl, isOnline = true }: Props) {
	const feed = usePostsFeed(user);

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
			/>
		);
	}

	return (
		<section className={styles.feed}>
			<header className={styles.pageHeader}>
				<div>
					<p className={styles.eyebrow}>CONNECTA COMMUNITY</p>
					<h1 className={styles.title}>Your feed</h1>
					<p className={styles.description}>
						Catch up with your community and share what matters to you.
					</p>
				</div>
				<div className={styles.feedBadge} aria-hidden="true">
					<ImageIcon className="h-6 w-6" />
				</div>
			</header>

			<div className={styles.feedLayout}>
				<aside className={styles.sidebar}>
					<section className={styles.profileCard} aria-label="Your profile">
						<div className={styles.profileAccent} />
						<div className="relative inline-block">
							<Avatar name={user.username} src={avatarUrl} className={styles.profileAvatar} />
							<span
								title={isOnline ? "Online" : "Offline"}
								className={`absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-white ${
									isOnline ? "bg-emerald-500" : "bg-slate-400"
								}`}
							/>
						</div>
						<p className={styles.profileName}>{user.username}</p>
						<p className={styles.profileHandle}>Your Connecta space</p>
						<div className={styles.profileDivider} />
						<p className={styles.profileMessage}>
							Good conversations start with a simple hello. Share something with
							your community today.
						</p>
					</section>

					<section className={styles.tipsCard}>
						<p className={styles.tipsTitle}>A little inspiration</p>
						<p className={styles.tip}>
							<span aria-hidden="true">01</span>
							Share a moment from your day.
						</p>
						<p className={styles.tip}>
							<span aria-hidden="true">02</span>
							Add a photo to bring your story to life.
						</p>
						<p className={styles.tip}>
							<span aria-hidden="true">03</span>
							Be kind and keep the conversation going.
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
						<section className={styles.postsSection} aria-label="Recent posts">
							<header className={styles.postsHeading}>
								<div>
									<h2>Recent posts</h2>
									<p>Latest from your community</p>
								</div>
								<span className={styles.postCount}>
									Showing {feed.posts.length}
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
								{feed.loadingMore ? "Loading..." : "Load more posts"}
							</button>
						</div>
					)}
				</div>
			</div>
		</section>
	);
}
