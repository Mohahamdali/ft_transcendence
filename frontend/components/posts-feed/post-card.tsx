"use client";

import { useState, type FormEvent } from "react";
import { Avatar } from "@/components/ui";
import { apiPost, type CurrentUser } from "@/lib/api";
import { avatarSrc } from "@/lib/profile";
import { REACTIONS, type Comment, type Post, type Reaction } from "./types";
import styles from "./post-card.module.css";
import composerStyles from "./post-composer.module.css";
import { useI18n } from "@/lib/i18n";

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
	deletingAttachmentIds: number[];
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
	onDeleteAttachment: (attachmentId: number) => void;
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
	deletingAttachmentIds,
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
	onDeleteAttachment,
}: Props) {
	const [translatedText, setTranslatedText] = useState<{
		content: string;
		locale: string;
		text: string;
	} | null>(null);
	const [showTranslation, setShowTranslation] = useState(false);
	const [translating, setTranslating] = useState(false);
	const [translateError, setTranslateError] = useState<string | null>(null);
	const [sameLanguageFor, setSameLanguageFor] = useState<{
		content: string;
		locale: string;
	} | null>(null);
	const { t, locale } = useI18n();
	const targetLang = locale;
	const currentTranslation =
		translatedText?.content === post.content && translatedText.locale === locale
			? translatedText.text
			: null;
	const sameLanguageNote =
		sameLanguageFor?.content === post.content && sameLanguageFor.locale === locale;
	const reactionLabel = (reaction: Reaction) => t(`posts.reaction.${reaction}`);

	async function handleToggleTranslate() {
		if (currentTranslation) {
			setShowTranslation((prev) => !prev);
			return;
		}
		setTranslating(true);
		setTranslateError(null);
		setSameLanguageFor(null);
		try {
			const result = await apiPost<{
				translated_text: string;
				same_language?: boolean;
			}>(`/api/posts/${post.id}/translate/`, { target_lang: targetLang });
			if (!result.ok || !result.data) {
				throw new Error(t("errors.translatePost"));
			}
			if (result.data.same_language) {
				setSameLanguageFor({ content: post.content, locale: targetLang });
			} else {
				setTranslatedText({
					content: post.content,
					locale: targetLang,
					text: result.data.translated_text,
				});
				setShowTranslation(true);
			}
		} catch (err) {
			setTranslateError(
				err instanceof Error ? err.message : t("errors.translatePost"),
			);
		} finally {
			setTranslating(false);
		}
	}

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
				<Avatar
					name={post.author}
					src={avatarSrc(post.author_avatar)}
					className={styles.avatar}
				/>
				<div className={styles.identity}>
					<p className={styles.author}>{post.author}</p>
					<time className={styles.date} dateTime={post.created_at}>
						{new Date(post.created_at).toLocaleString(locale)}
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
								{t("posts.edit")}
							</button>
						)}
						<button
							type="button"
							onClick={onDeletePost}
							disabled={deletingPost || editing}
							className={styles.deleteButton}
						>
							{deletingPost ? t("posts.deleting") : t("posts.delete")}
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
					{post.attachments.length > 0 && (
						<ul className="mt-3 space-y-2" aria-label={t("posts.attachments")}>
							{post.attachments.map((attachment) => (
								<li
									key={attachment.id}
									className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 text-sm"
								>
									<span className="min-w-0 truncate" dir="auto">
										{attachment.file_name}
									</span>
									<button
										type="button"
										onClick={() => onDeleteAttachment(attachment.id)}
										disabled={savingEdit || deletingAttachmentIds.includes(attachment.id)}
										className={styles.cancelButton}
									>
										{deletingAttachmentIds.includes(attachment.id)
											? t("posts.removingAttachment")
											: t("posts.removeAttachment")}
									</button>
								</li>
							))}
						</ul>
					)}
					<div className={styles.editActions}>
						<button
							type="button"
							onClick={onCancelEdit}
							disabled={savingEdit}
							className={styles.cancelButton}
						>
							{t("posts.cancel")}
						</button>
						<button
							type="button"
							onClick={onSaveEdit}
							disabled={savingEdit || !editContent.trim()}
							className={styles.saveButton}
						>
							{savingEdit ? t("posts.saving") : t("posts.save")}
						</button>
					</div>
				</div>
			) : (
				<>
					{post.content.trim() && (
						<div>
							<p className={styles.caption}>{post.content}</p>
							{showTranslation && currentTranslation && (
								<p className={`${styles.caption} mt-2 border-s-2 border-brand-300 ps-3 text-slate-700`}>
									{currentTranslation}
								</p>
							)}
							{sameLanguageNote && (
								<p className="mt-1 text-xs text-slate-400">{t("posts.sameLanguage")}</p>
							)}
							{translateError && (
								<p className="mt-1 text-xs text-red-600">{translateError}</p>
							)}
							<button
								type="button"
								onClick={() => void handleToggleTranslate()}
								disabled={translating}
								className="mt-1.5 text-xs font-semibold text-brand-600 hover:underline disabled:opacity-60"
							>
								{translating
									? t("posts.translating")
									: showTranslation && currentTranslation
										? t("posts.seeOriginal")
										: t("posts.translate")}
							</button>
						</div>
					)}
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
							{post.my_reaction ? reactionLabel(post.my_reaction) : t("posts.like")}
						</button>
						<button
							type="button"
							onClick={onToggleReactionPicker}
							disabled={liking}
							aria-label={t("posts.chooseReaction")}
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
							aria-label={t("posts.chooseReaction")}
						>
							{REACTIONS.map((reaction) => (
								<button
									key={reaction.value}
									type="button"
									onClick={() => onReaction(post, reaction.value)}
									disabled={liking}
									aria-label={reactionLabel(reaction.value)}
									aria-pressed={post.my_reaction === reaction.value}
									className={`${styles.reactionOption} ${
										post.my_reaction === reaction.value
											? styles.reactionOptionSelected
											: ""
									}`}
								>
									<span aria-hidden="true">{reaction.emoji}</span>
									<span>{reactionLabel(reaction.value)}</span>
								</button>
							))}
						</div>
					)}
				</div>

				<div className={styles.reactionSummary} aria-label={t("posts.reactions")}>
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
					) && <span className={styles.noReactions}>{t("posts.firstReaction")}</span>}
				</div>
			</div>

			<div className={styles.commentsToggle}>
				<button type="button" onClick={onToggleComments}>
					{commentsExpanded ? t("posts.hideComments") : t("posts.viewComments")}
				</button>
			</div>

			{commentsExpanded && (
				<section className={styles.comments} aria-label={t("posts.comments")}>
					{commentsLoading ? (
						<p className={styles.commentStatus}>{t("posts.loadingComments")}</p>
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
															? t("posts.deleting")
															: t("posts.delete")}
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
									placeholder={t("posts.writeComment")}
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
										{submittingComment ? t("posts.commenting") : t("posts.comment")}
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
