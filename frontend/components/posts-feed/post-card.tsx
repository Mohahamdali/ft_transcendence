"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { BookmarkIcon, MessageCircleIcon, ShareIcon } from "@/components/icons";
import { Avatar } from "@/components/ui";
import { apiPost, type CurrentUser } from "@/lib/api";
import { avatarSrc } from "@/lib/profile";
import { Comments } from "./comments";
import { Lightbox } from "./lightbox";
import { timeAgo } from "./time-ago";
import { REACTIONS, type Comment, type Post, type Reaction } from "./types";
import styles from "./post-card.module.css";
import { useI18n } from "@/lib/i18n";

type Props = {
	post: Post;
	user: CurrentUser;
	avatarUrl?: string | null;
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
	onReply: (parentId: number, content: string) => Promise<boolean>;
	onLikeComment: (comment: Comment) => void;
	onToggleSaved: () => void;
};

export function PostCard({
	post,
	user,
	avatarUrl,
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
	onReply,
	onLikeComment,
	onToggleSaved,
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
	const [menuOpen, setMenuOpen] = useState(false);
	const menuRef = useRef<HTMLDivElement>(null);
	const [openImage, setOpenImage] = useState<number | null>(null);
	const [shareStatus, setShareStatus] = useState<string | null>(null);
	const isOwner = post.author === user.username;
	const activeReactions = REACTIONS.filter(({ value }) => post.reaction_counts[value] > 0);
	const imageAttachments = post.attachments.filter((attachment) =>
		attachment.file_type.startsWith("image/"),
	);
	const fileAttachments = post.attachments.filter(
		(attachment) => !attachment.file_type.startsWith("image/"),
	);
	const totalReactions = REACTIONS.reduce(
		(sum, { value }) => sum + post.reaction_counts[value],
		0,
	);
	const myReaction = REACTIONS.find(({ value }) => value === post.my_reaction);

	useEffect(() => {
		if (!menuOpen) return;
		function close(event: MouseEvent | KeyboardEvent) {
			if (event instanceof KeyboardEvent) {
				if (event.key === "Escape") setMenuOpen(false);
				return;
			}
			if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
		}
		document.addEventListener("mousedown", close);
		document.addEventListener("keydown", close);
		return () => {
			document.removeEventListener("mousedown", close);
			document.removeEventListener("keydown", close);
		};
	}, [menuOpen]);

	useEffect(() => {
		if (!shareStatus) return;
		const timer = setTimeout(() => setShareStatus(null), 2500);
		return () => clearTimeout(timer);
	}, [shareStatus]);

	async function sharePost() {
		const url = `${window.location.origin}/posts/${post.id}`;
		try {
			if (navigator.share) {
				await navigator.share({ url });
			} else {
				await navigator.clipboard.writeText(url);
				setShareStatus(t("posts.linkCopied"));
			}
		} catch (error) {
			// Closing the system share sheet is not an error.
			if (error instanceof DOMException && error.name === "AbortError") return;
			setShareStatus(t("errors.sharePost"));
		}
	}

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
				translated_text?: string;
				same_language?: boolean;
			}>(`/api/posts/${post.id}/translate/`, { target_lang: targetLang });
			if (result.data?.same_language) {
				setSameLanguageFor({ content: post.content, locale: targetLang });
			} else if (!result.ok || !result.data?.translated_text) {
				throw new Error(t("errors.translatePost"));
			} else {
				setTranslatedText({
					content: post.content,
					locale: targetLang,
					text: result.data.translated_text,
				});
				setShowTranslation(true);
			}
		} catch {
			setTranslateError(t("errors.translatePost"));
		} finally {
			setTranslating(false);
		}
	}

	function renderAttachment(attachment: Post["attachments"][number]) {
		return (
			<a
				key={attachment.id}
				href={attachment.url}
				target="_blank"
				rel="noreferrer"
				className={styles.fileLink}
			>
				<span className={styles.fileBadge} aria-hidden="true">PDF</span>
				<span className={styles.fileLinkName} dir="auto">{attachment.file_name}</span>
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
					<Link href={`/profile/${post.author_id}`} className={styles.author}>
						{post.author}
					</Link>
					<span className={styles.date}>
						{post.group && (
							<>
								<Link href={`/groups/${post.group.id}`} className="font-medium hover:underline">
									<bdi>{post.group.name}</bdi>
								</Link>
								{" · "}
							</>
						)}
						<time
							dateTime={post.created_at}
							title={new Date(post.created_at).toLocaleString(locale)}
						>
							{timeAgo(post.created_at, locale)}
						</time>
					</span>
				</div>
				{(isOwner || post.can_delete) && !editing && (
					<div className={styles.menu} ref={menuRef}>
						<button
							type="button"
							onClick={() => setMenuOpen((open) => !open)}
							aria-label={t("posts.moreOptions")}
							aria-haspopup="menu"
							aria-expanded={menuOpen}
							className={styles.menuTrigger}
						>
							<svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true">
								<circle cx="4" cy="10" r="1.8" />
								<circle cx="10" cy="10" r="1.8" />
								<circle cx="16" cy="10" r="1.8" />
							</svg>
						</button>
						{menuOpen && (
							<div className={styles.menuList} role="menu">
								{isOwner && (
									<button
										type="button"
										role="menuitem"
										onClick={() => {
											setMenuOpen(false);
											onStartEdit(post);
										}}
										className={styles.menuItem}
									>
										{t("posts.edit")}
									</button>
								)}
								<button
									type="button"
									role="menuitem"
									onClick={() => {
										setMenuOpen(false);
										onDeletePost();
									}}
									disabled={deletingPost}
									className={`${styles.menuItem} ${styles.menuItemDanger}`}
								>
									{deletingPost ? t("posts.deleting") : t("posts.delete")}
								</button>
							</div>
						)}
					</div>
				)}
			</header>

			{editing ? (
				<div className={styles.editForm}>
					<textarea
						value={editContent}
						onChange={(event) => onEditContentChange(event.target.value)}
						disabled={savingEdit}
						className={styles.editTextarea}
						rows={4}
					/>
					{post.attachments.length > 0 && (
						<ul className={styles.editAttachments} aria-label={t("posts.attachments")}>
							{post.attachments.map((attachment) => (
								<li key={attachment.id}>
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
						<div className={styles.body}>
							<p className={styles.caption} dir="auto">{post.content}</p>
							{showTranslation && currentTranslation && (
								<p className={`${styles.caption} ${styles.translation}`} dir="auto">
									{currentTranslation}
								</p>
							)}
							{sameLanguageNote && (
								<p className={styles.note}>{t("posts.sameLanguage")}</p>
							)}
							{translateError && (
								<p className={`${styles.note} ${styles.noteError}`}>{translateError}</p>
							)}
							<button
								type="button"
								onClick={() => void handleToggleTranslate()}
								disabled={translating}
								className={styles.translateButton}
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
							{imageAttachments.length > 0 && (
								<div
									className={styles.imageGallery}
									data-count={Math.min(imageAttachments.length, 4)}
								>
									{imageAttachments.slice(0, 4).map((attachment, index) => (
										<button
											type="button"
											key={attachment.id}
											onClick={() => setOpenImage(index)}
											aria-label={t("posts.openPhoto", { number: index + 1 })}
											className={styles.imageGalleryItem}
										>
											<img
												src={attachment.url}
												alt={attachment.file_name}
												loading="lazy"
												className={styles.image}
											/>
											{index === 3 && imageAttachments.length > 4 && (
												<span className={styles.moreImages}>
													+{imageAttachments.length - 4}
												</span>
											)}
										</button>
									))}
								</div>
							)}
							{fileAttachments.map(renderAttachment)}
						</div>
					)}
				</>
			)}

			{totalReactions > 0 && (
				<div className={styles.stats}>
					<span className={styles.statEmojis} aria-hidden="true">
						{activeReactions.map((reaction) => (
							<span
								key={reaction.value}
								title={`${reactionLabel(reaction.value)} ${post.reaction_counts[reaction.value]}`}
							>
								{reaction.emoji}
							</span>
						))}
					</span>
					<span
						className={styles.statTotal}
						aria-label={`${t("posts.reactions")}: ${activeReactions
							.map((reaction) => `${reactionLabel(reaction.value)} ${post.reaction_counts[reaction.value]}`)
							.join(", ")}`}
					>
						{totalReactions}
					</span>
				</div>
			)}

			<div className={styles.actions}>
				<div className={styles.reactionArea}>
					<button
						type="button"
						onClick={() => onReaction(post, post.my_reaction ?? "liked")}
						disabled={liking}
						aria-label={post.my_reaction ? reactionLabel(post.my_reaction) : t("posts.like")}
						aria-pressed={post.my_reaction !== null}
						className={`${styles.actionButton} ${
							post.my_reaction ? styles.reactionSelected : ""
						}`}
					>
						{myReaction ? (
							<span aria-hidden="true" className={styles.actionEmoji}>
								{myReaction.emoji}
							</span>
						) : (
							<svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
								<path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3Zm0 0 4-7a2.5 2.5 0 0 1 2.5 2.5V9h5.2a2 2 0 0 1 2 2.3l-1.3 8A2 2 0 0 1 17.4 21H7" />
							</svg>
						)}
						<span className={styles.actionLabel}>
							{post.my_reaction ? reactionLabel(post.my_reaction) : t("posts.like")}
						</span>
					</button>
					<button
						type="button"
						onClick={onToggleReactionPicker}
						disabled={liking}
						aria-label={t("posts.chooseReaction")}
						aria-expanded={reactionPickerOpen}
						className={styles.reactionMenuTrigger}
					>
						<svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
							<path d="M5.5 7.5 10 12l4.5-4.5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
						</svg>
					</button>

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
									title={reactionLabel(reaction.value)}
									aria-pressed={post.my_reaction === reaction.value}
									className={`${styles.reactionOption} ${
										post.my_reaction === reaction.value
											? styles.reactionOptionSelected
											: ""
									}`}
								>
									<span aria-hidden="true">{reaction.emoji}</span>
								</button>
							))}
						</div>
					)}
				</div>

				<button
					type="button"
					onClick={onToggleComments}
					aria-expanded={commentsExpanded}
					className={`${styles.actionButton} ${commentsExpanded ? styles.actionButtonActive : ""}`}
				>
					<MessageCircleIcon className="h-5 w-5" />
					<span className={styles.actionLabel}>{t("posts.comment")}</span>
					{post.comment_count > 0 && <span>{post.comment_count}</span>}
				</button>
				<button type="button" onClick={() => void sharePost()} aria-label={t("posts.share")} className={styles.actionButton}>
					<ShareIcon />
					<span className={styles.actionLabel}>{t("posts.share")}</span>
				</button>
				<button
					type="button"
					onClick={onToggleSaved}
					aria-pressed={post.is_saved}
					aria-label={post.is_saved ? t("posts.unsavePost") : t("posts.savePost")}
					title={post.is_saved ? t("posts.unsavePost") : t("posts.savePost")}
					className={`${styles.actionButton} ${styles.saveAction}`}
				>
					<BookmarkIcon />
				</button>
			</div>

			<p role="status" className={shareStatus ? styles.shareStatus : "sr-only"}>
				{shareStatus}
			</p>

			{commentsExpanded && (
				<Comments
					user={user}
					avatarUrl={avatarUrl}
					comments={comments}
					loading={commentsLoading}
					content={commentContent}
					submitting={submittingComment}
					deletingIds={deletingCommentIds}
					onContentChange={onCommentContentChange}
					onSubmit={onSubmitComment}
					onReply={onReply}
					onLike={onLikeComment}
					onDelete={onDeleteComment}
				/>
			)}

			{openImage !== null && imageAttachments[openImage] && (
				<Lightbox
					images={imageAttachments}
					index={openImage}
					onIndexChange={setOpenImage}
					onClose={() => setOpenImage(null)}
				/>
			)}
		</article>
	);
}
