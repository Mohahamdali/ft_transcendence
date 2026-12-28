"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
	apiDelete,
	apiPatch,
	apiPost,
	apiPostMultipart,
	type CurrentUser,
} from "@/lib/api";
import { REACTIONS } from "./types";
import { useI18n } from "@/lib/i18n";
import type {
	Comment,
	FeedFilter,
	PaginatedPosts,
	Post,
	Reaction,
	ReactionResponse,
} from "./types";

const MAX_ATTACHMENTS = 10;
const MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024;
const ALLOWED_ATTACHMENT = /\.(jpe?g|png|gif|webp|pdf)$/i;
const ALLOWED_ATTACHMENT_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf"];

function isPaginatedPosts(value: unknown): value is PaginatedPosts {
	return (
		typeof value === "object" &&
		value !== null &&
		"results" in value &&
		Array.isArray(value.results) &&
		"next" in value &&
		(value.next === null || typeof value.next === "string")
	);
}

export type UsePostsFeedOptions = {
	authorId?: string | number;
	authorUsername?: string;
	postId?: string | number;
	groupId?: number;
	filter?: FeedFilter;
};

export function usePostsFeed(user: CurrentUser, options?: UsePostsFeedOptions) {
	const { t } = useI18n();
	const authorId = options?.authorId;
	const authorUsername = options?.authorUsername;
	const postId = options?.postId;
	const groupId = options?.groupId;
	const filter = options?.filter ?? "all";
	const [reloadKey, setReloadKey] = useState(0);
	const feedVersion = useRef(0);
	const uploadStartedAt = useRef<number | null>(null);
	const uploadProgressTimer = useRef<ReturnType<typeof setTimeout> | null>(
		null,
	);
	const [posts, setPosts] = useState<Post[]>([]);
	const [nextPageUrl, setNextPageUrl] = useState<string | null>(null);
	const [loadingPosts, setLoadingPosts] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);

	const [content, setContent] = useState("");
	const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
	const [publishing, setPublishing] = useState(false);
	const [uploadProgress, setUploadProgress] = useState<number | null>(null);

	const [likingPostIds, setLikingPostIds] = useState<number[]>([]);
	const [openReactionPostId, setOpenReactionPostId] = useState<number | null>(
		null,
	);

	const [commentsByPost, setCommentsByPost] = useState<
		Record<number, Comment[]>
	>({});
	const [expandedCommentPostIds, setExpandedCommentPostIds] = useState<
		number[]
	>([]);
	const [loadingCommentPostIds, setLoadingCommentPostIds] = useState<number[]>(
		[],
	);
	const [commentContentByPost, setCommentContentByPost] = useState<
		Record<number, string>
	>({});
	const [submittingCommentPostIds, setSubmittingCommentPostIds] = useState<
		number[]
	>([]);
	const [deletingCommentIds, setDeletingCommentIds] = useState<number[]>([]);

	const [deletingPostIds, setDeletingPostIds] = useState<number[]>([]);
	const [deletingAttachmentIds, setDeletingAttachmentIds] = useState<number[]>([]);
	const [editingPostId, setEditingPostId] = useState<number | null>(null);
	const [editContent, setEditContent] = useState("");
	const [savingEdit, setSavingEdit] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(
		() => () => {
			if (uploadProgressTimer.current) {
				clearTimeout(uploadProgressTimer.current);
			}
		},
		[],
	);

	useEffect(() => {
		const updateReaction = (event: Event) => {
			const update = (event as CustomEvent<{
				post_id: number;
				user_id: number;
				reaction: Reaction | null;
				reaction_counts: Post["reaction_counts"];
			}>).detail;
			if (!update) return;

			setPosts((current) =>
				current.map((post) =>
					post.id === update.post_id
						? {
								...post,
								reaction_counts: update.reaction_counts,
								...(update.user_id === user.id
									? { my_reaction: update.reaction }
									: {}),
							}
						: post,
				),
			);
		};

		window.addEventListener("post-reaction-changed", updateReaction);
		return () =>
			window.removeEventListener("post-reaction-changed", updateReaction);
	}, [user.id]);

	useEffect(() => {
		const controller = new AbortController();

		async function loadPosts() {
			try {
				if (postId !== undefined) {
					const response = await fetch(
						`/api/posts/${encodeURIComponent(String(postId))}/`,
						{ credentials: "same-origin", cache: "no-store", signal: controller.signal },
					);
					if (response.status === 404) {
						setPosts([]);
						setNextPageUrl(null);
						return;
					}
					if (!response.ok) throw new Error(t("errors.postsLoad"));
					const post = (await response.json()) as Post;
					setPosts(typeof post?.id === "number" ? [post] : []);
					setNextPageUrl(null);
					return;
				}

				const endpoint =
					authorId !== undefined
						? `/api/posts/?author=${encodeURIComponent(String(authorId))}`
						: groupId !== undefined
							? `/api/posts/?group=${groupId}`
							: `/api/posts/?feed=${filter}`;
				const response = await fetch(endpoint, {
					credentials: "same-origin",
					cache: "no-store",
					signal: controller.signal,
				});
				if (!response.ok) {
					throw new Error(t("errors.postsLoad"));
				}

				const data: unknown = await response.json();
				if (!isPaginatedPosts(data)) {
					throw new Error(t("errors.invalidResponse"));
				}

				const filteredResults = authorUsername
					? data.results.filter((post) => post.author === authorUsername)
					: data.results;

				setPosts(filteredResults);
				setNextPageUrl(data.next);
			} catch (loadError) {
				if (loadError instanceof Error && loadError.name === "AbortError") {
					return;
				}
				setError(
					loadError instanceof Error
						? loadError.message
						: t("errors.failedToLoadPosts"),
				);
			} finally {
				if (!controller.signal.aborted) setLoadingPosts(false);
			}
		}

		feedVersion.current += 1;
		setError(null);
		setLoadingPosts(true);
		loadPosts();
		return () => controller.abort();
	}, [user.id, authorId, authorUsername, postId, groupId, filter, reloadKey, t]);

	async function loadMorePosts() {
		if (!nextPageUrl || loadingMore) return;

		const version = feedVersion.current;
		setLoadingMore(true);
		setError(null);
		try {
			const response = await fetch(nextPageUrl, {
				credentials: "same-origin",
				cache: "no-store",
			});
			if (!response.ok) {
				throw new Error(t("errors.postsLoadMore"));
			}

			const data: unknown = await response.json();
			if (!isPaginatedPosts(data)) {
				throw new Error(t("errors.invalidResponse"));
			}
			const filteredResults = authorUsername
				? data.results.filter((post) => post.author === authorUsername)
				: data.results;
			if (version !== feedVersion.current) return;
			setPosts((current) => {
				const known = new Set(current.map((post) => post.id));
				return [...current, ...filteredResults.filter((post) => !known.has(post.id))];
			});
			setNextPageUrl(data.next);
		} catch (loadError) {
			if (version !== feedVersion.current) return;
			setError(
				loadError instanceof Error
					? loadError.message
					: t("errors.failedToLoadMorePosts"),
			);
		} finally {
			setLoadingMore(false);
		}
	}

	async function publishPost(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const text = content.trim();
		if ((!text && selectedFiles.length === 0) || publishing) return;
		if (
			selectedFiles.length > MAX_ATTACHMENTS ||
			selectedFiles.some(
				(file) =>
					file.size > MAX_ATTACHMENT_SIZE ||
					!ALLOWED_ATTACHMENT.test(file.name) ||
					!ALLOWED_ATTACHMENT_TYPES.includes(file.type),
			)
		) {
			setError(t("posts.invalidAttachment"));
			return;
		}

		if (uploadProgressTimer.current) {
			clearTimeout(uploadProgressTimer.current);
			uploadProgressTimer.current = null;
		}
		uploadStartedAt.current =
			selectedFiles.length > 0 ? Date.now() : null;
		setPublishing(true);
		setUploadProgress(selectedFiles.length > 0 ? 0 : null);
		setError(null);
		try {
			const formData = new FormData();
			formData.append("content", text);
			if (groupId !== undefined) formData.append("group", String(groupId));
			selectedFiles.forEach((file) => formData.append("attachments", file));

			const result = await apiPostMultipart<Post>(
				"/api/posts/",
				formData,
				selectedFiles.length > 0 ? setUploadProgress : undefined,
			);
			if (!result.ok || result.status !== 201 || !result.data) {
				throw new Error(t("errors.postsPublish"));
			}

			setPosts((current) => [result.data!, ...current]);
			setContent("");
			setSelectedFiles([]);
			if (uploadStartedAt.current !== null) {
				setUploadProgress(100);
				const elapsed = Date.now() - uploadStartedAt.current;
				const remainingTime = Math.max(0, 3000 - elapsed);

				if (remainingTime === 0) {
					setUploadProgress(null);
				} else {
					uploadProgressTimer.current = setTimeout(() => {
						setUploadProgress(null);
						uploadProgressTimer.current = null;
					}, remainingTime);
				}
			}
		} catch (publishError) {
			if (uploadProgressTimer.current) {
				clearTimeout(uploadProgressTimer.current);
				uploadProgressTimer.current = null;
			}
			setUploadProgress(null);
			uploadStartedAt.current = null;
			setError(
				publishError instanceof Error
					? publishError.message
					: t("errors.failedToPublish"),
			);
		} finally {
			setPublishing(false);
		}
	}

	async function toggleReaction(post: Post, selectedReaction: Reaction) {
		if (likingPostIds.includes(post.id)) return;

		setLikingPostIds((current) => [...current, post.id]);
		setError(null);
		const previousReaction = post.my_reaction;
		const previousCounts = post.reaction_counts;
		const reaction =
			previousReaction === selectedReaction ? null : selectedReaction;
		const counts = { ...previousCounts };
		if (previousReaction) counts[previousReaction] = Math.max(0, counts[previousReaction] - 1);
		if (reaction) counts[reaction] += 1;

		setPosts((current) =>
			current.map((item) =>
				item.id === post.id
					? { ...item, my_reaction: reaction, reaction_counts: counts }
					: item,
			),
		);
		setOpenReactionPostId(null);

		try {
			const result = await apiPost<ReactionResponse>(
				`/api/posts/${post.id}/like/`,
				{ reaction },
			);
			const data = result.data;
			if (
				!result.ok ||
				result.status !== 200 ||
				!data ||
				!REACTIONS.every(
					({ value }) => typeof data.reaction_counts?.[value] === "number",
				)
			) {
				throw new Error(t("errors.postsReaction"));
			}

			setPosts((current) =>
				current.map((item) =>
					item.id === post.id
						? {
								...item,
								my_reaction: data.reaction,
								reaction_counts: data.reaction_counts,
							}
						: item,
				),
			);
		} catch (reactionError) {
			setPosts((current) =>
				current.map((item) =>
					item.id === post.id
						? {
								...item,
								my_reaction: previousReaction,
								reaction_counts: previousCounts,
							}
						: item,
				),
			);
			setError(
				reactionError instanceof Error
					? reactionError.message
					: t("errors.failedToUpdateReaction"),
			);
		} finally {
			setLikingPostIds((current) => current.filter((id) => id !== post.id));
		}
	}

	function updatePost(postId: number, update: (post: Post) => Partial<Post>) {
		setPosts((current) =>
			current.map((post) => (post.id === postId ? { ...post, ...update(post) } : post)),
		);
	}

	async function toggleSaved(post: Post) {
		const saved = !post.is_saved;
		updatePost(post.id, () => ({ is_saved: saved }));
		setError(null);
		const path = `/api/posts/${post.id}/save/`;
		const result = await (saved ? apiPost(path) : apiDelete(path)).catch(() => null);
		if (!result?.ok) {
			updatePost(post.id, () => ({ is_saved: !saved }));
			setError(t("errors.savePost"));
		}
	}

	async function toggleComments(postId: number) {
		if (expandedCommentPostIds.includes(postId)) {
			setExpandedCommentPostIds((current) =>
				current.filter((id) => id !== postId),
			);
			return;
		}

		setExpandedCommentPostIds((current) => [...current, postId]);
		if (commentsByPost[postId] !== undefined) return;

		setLoadingCommentPostIds((current) => [...current, postId]);
		setError(null);
		try {
			const response = await fetch(`/api/posts/${postId}/comments/`, {
				credentials: "same-origin",
				cache: "no-store",
			});
			if (!response.ok) {
				throw new Error(t("errors.failedToLoadComments"));
			}
			const data: unknown = await response.json();
			if (!Array.isArray(data)) throw new Error(t("errors.postsCommentsResponse"));

			setCommentsByPost((current) => ({
				...current,
				[postId]: data as Comment[],
			}));
			updatePost(postId, () => ({ comment_count: data.length }));
		} catch (loadError) {
			setError(
				loadError instanceof Error
					? loadError.message
					: t("errors.failedToLoadComments"),
			);
		} finally {
			setLoadingCommentPostIds((current) =>
				current.filter((id) => id !== postId),
			);
		}
	}

	async function publishComment(
		event: FormEvent<HTMLFormElement>,
		postId: number,
	) {
		event.preventDefault();
		const comment = (commentContentByPost[postId] ?? "").trim();
		if (!comment || submittingCommentPostIds.includes(postId)) return;

		setSubmittingCommentPostIds((current) => [...current, postId]);
		setError(null);
		try {
			const result = await apiPost<Comment>(
				`/api/posts/${postId}/comments/`,
				{ content: comment },
			);
			if (!result.ok || result.status !== 201 || !result.data) {
				throw new Error(t("errors.postsComment"));
			}

			setCommentsByPost((current) => ({
				...current,
				[postId]: [...(current[postId] ?? []), result.data!],
			}));
			updatePost(postId, (post) => ({ comment_count: post.comment_count + 1 }));
			setCommentContentByPost((current) => ({ ...current, [postId]: "" }));
		} catch (publishError) {
			setError(
				publishError instanceof Error
					? publishError.message
					: t("errors.failedToPublishComment"),
			);
		} finally {
			setSubmittingCommentPostIds((current) =>
				current.filter((id) => id !== postId),
			);
		}
	}

	async function publishReply(postId: number, parentId: number, content: string) {
		setError(null);
		const result = await apiPost<Comment>(`/api/posts/${postId}/comments/`, {
			content,
			parent: parentId,
		}).catch(() => null);
		const reply = result?.status === 201 ? result.data : null;
		if (!reply) {
			setError(t("errors.postsComment"));
			return false;
		}
		setCommentsByPost((current) => ({
			...current,
			[postId]: [...(current[postId] ?? []), reply],
		}));
		updatePost(postId, (post) => ({ comment_count: post.comment_count + 1 }));
		return true;
	}

	async function toggleCommentLike(postId: number, comment: Comment) {
		const apply = (liked: boolean, count: number) =>
			setCommentsByPost((current) => ({
				...current,
				[postId]: (current[postId] ?? []).map((item) =>
					item.id === comment.id ? { ...item, is_liked: liked, like_count: count } : item,
				),
			}));
		const liked = !comment.is_liked;
		apply(liked, Math.max(0, comment.like_count + (liked ? 1 : -1)));
		setError(null);
		const path = `/api/posts/${postId}/comments/${comment.id}/like/`;
		const result = await (liked ? apiPost(path) : apiDelete(path)).catch(() => null);
		if (result?.ok && typeof result.data?.like_count === "number") {
			apply(liked, result.data.like_count);
		} else {
			apply(comment.is_liked, comment.like_count);
			setError(t("errors.likeComment"));
		}
	}

	async function deletePost(postId: number) {
		if (deletingPostIds.includes(postId)) return;
		if (!window.confirm(t("posts.deleteConfirm"))) return;

		setDeletingPostIds((current) => [...current, postId]);
		setError(null);
		try {
			const result = await apiDelete(`/api/posts/${postId}/`);
			if (!result.ok || result.status !== 204) {
				throw new Error(t("errors.postsDelete"));
			}
			setPosts((current) => current.filter((post) => post.id !== postId));
		} catch (deleteError) {
			setError(
				deleteError instanceof Error
					? deleteError.message
					: t("errors.failedToDeletePost"),
			);
		} finally {
			setDeletingPostIds((current) => current.filter((id) => id !== postId));
		}
	}

	async function deleteComment(postId: number, commentId: number) {
		if (deletingCommentIds.includes(commentId)) return;

		setDeletingCommentIds((current) => [...current, commentId]);
		setError(null);
		try {
			const result = await apiDelete(
				`/api/posts/${postId}/comments/${commentId}/`,
			);
			if (!result.ok || result.status !== 204) {
				throw new Error(t("errors.commentsDelete"));
			}
			setCommentsByPost((current) => ({
				...current,
				[postId]: (current[postId] ?? []).filter(
					(comment) => comment.id !== commentId && comment.parent !== commentId,
				),
			}));
			const removed = (commentsByPost[postId] ?? []).filter(
				(comment) => comment.id === commentId || comment.parent === commentId,
			).length;
			updatePost(postId, (post) => ({
				comment_count: Math.max(0, post.comment_count - removed),
			}));
		} catch (deleteError) {
			setError(
				deleteError instanceof Error
					? deleteError.message
					: t("errors.failedToDeleteComment"),
			);
		} finally {
			setDeletingCommentIds((current) =>
				current.filter((id) => id !== commentId),
			);
		}
	}

	async function deleteAttachment(postId: number, attachmentId: number) {
		if (deletingAttachmentIds.includes(attachmentId)) return;
		if (!window.confirm(t("posts.removeAttachmentConfirm"))) return;

		setDeletingAttachmentIds((current) => [...current, attachmentId]);
		setError(null);
		try {
			const result = await apiDelete(
				`/api/posts/${postId}/attachments/${attachmentId}/`,
			);
			if (!result.ok || result.status !== 204) {
				throw new Error(t("errors.attachmentDelete"));
			}
			setPosts((current) =>
				current.map((post) =>
					post.id === postId
						? {
								...post,
								attachments: post.attachments.filter(
									(attachment) => attachment.id !== attachmentId,
								),
							}
						: post,
				),
			);
		} catch (deleteError) {
			setError(
				deleteError instanceof Error
					? deleteError.message
					: t("errors.attachmentDelete"),
			);
		} finally {
			setDeletingAttachmentIds((current) =>
				current.filter((id) => id !== attachmentId),
			);
		}
	}

	function startEditing(post: Post) {
		setEditingPostId(post.id);
		setEditContent(post.content);
		setError(null);
	}

	function cancelEditing() {
		setEditingPostId(null);
		setEditContent("");
	}

	async function saveEdit(postId: number) {
		if (savingEdit) return;
		const updatedContent = editContent.trim();
		if (!updatedContent) {
			setError(t("posts.contentRequired"));
			return;
		}

		setSavingEdit(true);
		setError(null);
		try {
			const result = await apiPatch<Post>(`/api/posts/${postId}/`, {
				content: updatedContent,
			});
			if (!result.ok || result.status !== 200 || !result.data) {
				throw new Error(t("errors.postsUpdate"));
			}

			setPosts((current) =>
				current.map((post) =>
					post.id === postId
						? {
								...post,
								content: result.data!.content,
								updated_at: result.data!.updated_at,
							}
						: post,
				),
			);
			cancelEditing();
		} catch (saveError) {
			setError(
				saveError instanceof Error
					? saveError.message
					: t("errors.failedToUpdatePost"),
			);
		} finally {
			setSavingEdit(false);
		}
	}

	return {
		posts,
		nextPageUrl,
		loadingPosts,
		loadingMore,
		content,
		selectedFiles,
		publishing,
		uploadProgress,
		likingPostIds,
		openReactionPostId,
		commentsByPost,
		expandedCommentPostIds,
		loadingCommentPostIds,
		commentContentByPost,
		submittingCommentPostIds,
		deletingCommentIds,
		deletingPostIds,
		deletingAttachmentIds,
		editingPostId,
		editContent,
		savingEdit,
		error,
		setContent,
		setSelectedFiles,
		setOpenReactionPostId,
		setCommentContentByPost,
		setEditContent,
		loadMorePosts,
		publishPost,
		toggleReaction,
		toggleComments,
		publishComment,
		publishReply,
		toggleCommentLike,
		toggleSaved,
		reload: () => setReloadKey((key) => key + 1),
		deletePost,
		deleteComment,
		deleteAttachment,
		startEditing,
		cancelEditing,
		saveEdit,
	};
}
