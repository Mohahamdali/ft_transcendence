"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUpIcon, HeartIcon } from "@/components/icons";
import { Avatar } from "@/components/ui";
import type { CurrentUser } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { avatarSrc } from "@/lib/profile";
import { timeAgo } from "./time-ago";
import type { Comment } from "./types";
import styles from "./post-card.module.css";

function CommentForm({
	user,
	avatarUrl,
	value,
	label,
	submitting,
	autoFocus = false,
	onChange,
	onSubmit,
	onCancel,
}: {
	user: CurrentUser;
	avatarUrl?: string | null;
	value: string;
	label: string;
	submitting: boolean;
	autoFocus?: boolean;
	onChange: (value: string) => void;
	onSubmit: (event: FormEvent<HTMLFormElement>) => void;
	onCancel?: () => void;
}) {
	const { t } = useI18n();
	const inputRef = useRef<HTMLTextAreaElement>(null);

	useEffect(() => {
		const input = inputRef.current;
		if (!autoFocus || !input) return;
		input.focus();
		input.setSelectionRange(input.value.length, input.value.length);
	}, [autoFocus]);

	function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
		if (event.key === "Escape") onCancel?.();
		if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
			event.preventDefault();
			event.currentTarget.form?.requestSubmit();
		}
	}

	return (
		<form onSubmit={onSubmit} className={styles.commentForm}>
			<Avatar name={user.username} src={avatarUrl} className={styles.commentAvatar} />
			<div className={styles.commentInput}>
				<textarea
					ref={inputRef}
					value={value}
					onChange={(event) => onChange(event.target.value)}
					onKeyDown={handleKeyDown}
					placeholder={label}
					aria-label={label}
					maxLength={5000}
					rows={1}
					dir="auto"
					readOnly={submitting}
					className={styles.commentTextarea}
				/>
				<button
					type="submit"
					disabled={!value.trim() || submitting}
					aria-label={t("posts.sendComment")}
					title={t("posts.sendComment")}
					className={styles.commentSubmit}
				>
					<ArrowUpIcon className="h-4 w-4" />
				</button>
			</div>
		</form>
	);
}

type Props = {
	user: CurrentUser;
	avatarUrl?: string | null;
	comments: Comment[];
	loading: boolean;
	content: string;
	submitting: boolean;
	deletingIds: number[];
	onContentChange: (value: string) => void;
	onSubmit: (event: FormEvent<HTMLFormElement>) => void;
	onReply: (parentId: number, content: string) => Promise<boolean>;
	onLike: (comment: Comment) => void;
	onDelete: (commentId: number) => void;
};

export function Comments({
	user,
	avatarUrl,
	comments,
	loading,
	content,
	submitting,
	deletingIds,
	onContentChange,
	onSubmit,
	onReply,
	onLike,
	onDelete,
}: Props) {
	const { t, locale } = useI18n();
	const [replyTo, setReplyTo] = useState<Comment | null>(null);
	const [replyText, setReplyText] = useState("");
	const [sendingReply, setSendingReply] = useState(false);
	const [openThreads, setOpenThreads] = useState<number[]>([]);
	const threads = comments.filter((comment) => comment.parent === null);

	function startReply(comment: Comment) {
		setReplyTo(comment);
		// Replies share one thread, so name the person when answering a reply.
		setReplyText(comment.parent !== null && comment.user_id !== user.id ? `@${comment.user} ` : "");
		const threadId = comment.parent ?? comment.id;
		setOpenThreads((current) => (current.includes(threadId) ? current : [...current, threadId]));
	}

	async function submitReply(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const text = replyText.trim();
		if (!replyTo || !text || sendingReply) return;
		setSendingReply(true);
		const sent = await onReply(replyTo.id, text);
		setSendingReply(false);
		if (sent) {
			setReplyTo(null);
			setReplyText("");
		}
	}

	function renderComment(comment: Comment) {
		const deleting = deletingIds.includes(comment.id);
		return (
			<article className={styles.comment} key={comment.id}>
				<Avatar
					name={comment.user}
					src={avatarSrc(comment.user_avatar)}
					className={styles.commentAvatar}
				/>
				<div className={styles.commentMain}>
					<div className={styles.commentBubble}>
						<Link href={`/profile/${comment.user_id}`} className={styles.commentAuthor}>
							{comment.user}
						</Link>
						<p className={styles.commentContent} dir="auto">
							{comment.content}
						</p>
					</div>
					<div className={styles.commentMeta}>
						<time
							dateTime={comment.created_at}
							title={new Date(comment.created_at).toLocaleString(locale)}
						>
							{timeAgo(comment.created_at, locale)}
						</time>
						<button type="button" onClick={() => startReply(comment)}>
							{t("posts.reply")}
						</button>
						{comment.user_id === user.id && (
							<button
								type="button"
								onClick={() => onDelete(comment.id)}
								disabled={deleting}
								className={styles.commentDelete}
							>
								{deleting ? t("posts.deleting") : t("posts.delete")}
							</button>
						)}
					</div>
				</div>
				<button
					type="button"
					onClick={() => onLike(comment)}
					aria-pressed={comment.is_liked}
					aria-label={`${t("posts.like")} · ${comment.like_count}`}
					className={styles.commentLike}
				>
					<HeartIcon className="h-4 w-4" />
					{comment.like_count > 0 && <span>{comment.like_count}</span>}
				</button>
			</article>
		);
	}

	return (
		<section className={styles.comments} aria-label={t("posts.comments")}>
			{loading ? (
				<p className={styles.commentStatus}>{t("posts.loadingComments")}</p>
			) : (
				<>
					{threads.length === 0 && (
						<p className={styles.commentStatus}>{t("posts.noComments")}</p>
					)}
					{threads.map((thread) => {
						const replies = comments.filter((comment) => comment.parent === thread.id);
						const open = openThreads.includes(thread.id);
						const replyingHere =
							replyTo !== null && (replyTo.parent ?? replyTo.id) === thread.id;
						return (
							<div key={thread.id}>
								{renderComment(thread)}
								<div className={styles.replies}>
									{replies.length > 0 && (
										<button
											type="button"
											aria-expanded={open}
											onClick={() =>
												setOpenThreads((current) =>
													open
														? current.filter((id) => id !== thread.id)
														: [...current, thread.id],
												)
											}
											className={styles.repliesToggle}
										>
											{open
												? t("posts.hideReplies")
												: t("posts.viewReplies", { count: replies.length })}
										</button>
									)}
									{open && replies.map(renderComment)}
									{replyingHere && (
										<CommentForm
											key={replyTo.id}
											user={user}
											avatarUrl={avatarUrl}
											value={replyText}
											label={t("posts.writeReply", { username: replyTo.user })}
											submitting={sendingReply}
											autoFocus
											onChange={setReplyText}
											onSubmit={(event) => void submitReply(event)}
											onCancel={() => setReplyTo(null)}
										/>
									)}
								</div>
							</div>
						);
					})}
					<CommentForm
						user={user}
						avatarUrl={avatarUrl}
						value={content}
						label={t("posts.writeComment")}
						submitting={submitting}
						onChange={onContentChange}
						onSubmit={onSubmit}
					/>
				</>
			)}
		</section>
	);
}
