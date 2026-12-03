"use client";

import type { FormEvent } from "react";
import { Avatar } from "@/components/ui";
import type { CurrentUser } from "@/lib/api";
import { REACTIONS, type Comment, type Post, type Reaction } from "./types";
import styles from "./post-card.module.css";
import composerStyles from "./post-composer.module.css";

type Props = {
	post: Post;
	user: CurrentUser;
	editing: boolean;
	editContent: string;
	savingEdit: boolean;
	deletingPost: boolean;
	liking: boolean;
	reactionPickerOpen: boolean;
	commentsExpanded: boolean;
	commentsLoading: boolean;
	comments: Comment[];
	commentContent: string;
	submittingComment: boolean;
	deletingCommentIds: number[];
	onReaction: (post: Post, reaction: Reaction) => void;
	onToggleReactionPicker: () => void;
	onStartEdit: (post: Post) => void;
	onEditContentChange: (value: string) => void;
	onSaveEdit: () => void;
	onCancelEdit: () => void;
	onDeletePost: () => void;
	onToggleComments: () => void;
	onCommentContentChange: (value: string) => void;
	onSubmitComment: (event: FormEvent<HTMLFormElement>) => void;
	onDeleteComment: (commentId: number) => void;
};

export function PostCard({
	post,
	user,
	editing,
	editContent,
	savingEdit,
	deletingPost,
	liking,
	reactionPickerOpen,
	commentsExpanded,
	commentsLoading,
	comments,
	commentContent,
	submittingComment,
	deletingCommentIds,
	onReaction,
	onToggleReactionPicker,
	onStartEdit,
	onEditContentChange,
	onSaveEdit,
	onCancelEdit,
	onDeletePost,
	onToggleComments,
	onCommentContentChange,
	onSubmitComment,
	onDeleteComment,
}: Props) {
	function renderAttachment(attachment: Post["attachments"][number]) {
		if (!attachment.file_type.startsWith("image/")) {
			return (
				<a
					key={attachment.id}
					href={attachment.url}
					target="_blank"
					rel="noreferrer"
					className={styles.fileLink}
				>
					PDF: {attachment.file_name}
				</a>
			);
		}

		return (
			<a
				key={attachment.id}
				href={attachment.url}
				target="_blank"
				rel="noreferrer"
			>
				<img
					src={attachment.url}
					alt={attachment.file_name}
					className={styles.image}
				/>
			</a>
		);
	}

	return (
		<article className={styles.card}>
			<header className={styles.header}>
				<Avatar name={post.author} className={styles.avatar} />
				<div className={styles.identity}>
					<p className={styles.author}>{post.author}</p>
					<time className={styles.date} dateTime={post.created_at}>
						{new Date(post.created_at).toLocaleString()}
					</time>
				</div>
				{post.author === user.username && (
					<div className={styles.ownerActions}>
						{!editing && (
							<button
								type="button"
								onClick={() => onStartEdit(post)}
								className={styles.editButton}
							>
								Edit
							</button>
						)}
						<button
							type="button"
							onClick={onDeletePost}
							disabled={deletingPost || editing}
							className={styles.deleteButton}
						>
							{deletingPost ? "Deleting..." : "Delete"}
						</button>
					</div>
				)}
			</header>

			{editing ? (
				<div className={styles.editForm}>
					<textarea
						value={editContent}
						onChange={(event) => onEditContentChange(event.target.value)}
						disabled={savingEdit}
						className={`${composerStyles.textarea} ${styles.editTextarea}`}
						rows={4}
					/>
					<div className={styles.editActions}>
						<button
							type="button"
							onClick={onCancelEdit}
							disabled={savingEdit}
							className={styles.cancelButton}
						>
							Cancel
						</button>
						<button
							type="button"
							onClick={onSaveEdit}
							disabled={savingEdit || !editContent.trim()}
							className={styles.saveButton}
						>
							{savingEdit ? "Saving..." : "Save"}
						</button>
					</div>
				</div>
			) : (
				<>
					{post.content && <p className={styles.caption}>{post.content}</p>}
					{post.attachments.length > 0 && (
						<div className={styles.attachments}>
							{post.attachments.map(renderAttachment)}
						</div>
					)}
				</>
			)}

			<div className={styles.actions}>
				<div className={styles.reactionArea}>
					<div className={styles.reactionControls}>
						<button
							type="button"
							onClick={() => onReaction(post, post.my_reaction ?? "liked")}
							disabled={liking}
							aria-pressed={post.my_reaction !== null}
							className={`${styles.reactionButton} ${
								post.my_reaction ? styles.reactionSelected : ""
							}`}
						>
							<span aria-hidden="true">
								{REACTIONS.find(({ value }) => value === post.my_reaction)?.emoji ??
									"♡"}
							</span>
							{REACTIONS.find(({ value }) => value === post.my_reaction)?.label ??
								"Like"}
						</button>
						<button
							type="button"
							onClick={onToggleReactionPicker}
							disabled={liking}
							aria-label="Choose a reaction"
							aria-expanded={reactionPickerOpen}
							className={styles.reactionMenuTrigger}
						>
							⌄
						</button>
					</div>

					{reactionPickerOpen && (
						<div
							className={styles.reactionPicker}
							role="group"
							aria-label="Choose your reaction"
						>
							{REACTIONS.map((reaction) => (
								<button
									key={reaction.value}
									type="button"
									onClick={() => onReaction(post, reaction.value)}
									disabled={liking}
									aria-label={reaction.label}
									aria-pressed={post.my_reaction === reaction.value}
									className={`${styles.reactionOption} ${
										post.my_reaction === reaction.value
											? styles.reactionOptionSelected
											: ""
									}`}
								>
									<span aria-hidden="true">{reaction.emoji}</span>
									<span>{reaction.label}</span>
								</button>
							))}
						</div>
					)}
				</div>

				<div className={styles.reactionSummary} aria-label="Reactions">
					{REACTIONS.filter(
						({ value }) => post.reaction_counts[value] > 0
					).map((reaction) => (
						<span key={reaction.value} className={styles.reactionCount}>
							<span aria-hidden="true">{reaction.emoji}</span>
							{post.reaction_counts[reaction.value]}
						</span>
					))}
					{REACTIONS.every(
						({ value }) => post.reaction_counts[value] === 0
					) && <span className={styles.noReactions}>Be the first to react</span>}
				</div>
			</div>

			<div className={styles.commentsToggle}>
				<button type="button" onClick={onToggleComments}>
					{commentsExpanded ? "Hide comments" : "View comments"}
				</button>
			</div>

			{commentsExpanded && (
				<section className={styles.comments} aria-label="Post comments">
					{commentsLoading ? (
						<p className={styles.commentStatus}>Loading comments...</p>
					) : (
						<>
							<div className={styles.commentList}>
								{comments.length === 0 ? (
									<p className={styles.commentStatus}>
										No comments yet. Start the conversation!
									</p>
								) : (
									comments.map((comment) => (
										<article className={styles.comment} key={comment.id}>
											<header className={styles.commentHeader}>
												<p className={styles.commentAuthor}>{comment.user}</p>
												{comment.user === user.username && (
													<button
														type="button"
														onClick={() => onDeleteComment(comment.id)}
														disabled={deletingCommentIds.includes(comment.id)}
														className={styles.deleteButton}
													>
														{deletingCommentIds.includes(comment.id)
															? "Deleting..."
															: "Delete"}
													</button>
												)}
											</header>
											<p className={styles.commentContent}>{comment.content}</p>
											<time
												className={styles.commentDate}
												dateTime={comment.created_at}
											>
												{new Date(comment.created_at).toLocaleString()}
											</time>
										</article>
									))
								)}
							</div>

							<form onSubmit={onSubmitComment} className={styles.commentForm}>
								<textarea
									value={commentContent}
									onChange={(event) =>
										onCommentContentChange(event.target.value)
									}
									placeholder="Write a comment..."
									maxLength={5000}
									rows={2}
									disabled={submittingComment}
									className={styles.commentTextarea}
								/>
								<div className={styles.commentActions}>
									<button
										type="submit"
										disabled={!commentContent.trim() || submittingComment}
										className={styles.commentSubmit}
									>
										{submittingComment ? "Commenting..." : "Comment"}
									</button>
								</div>
							</form>
						</>
					)}
				</section>
			)}
		</article>
	);
}
