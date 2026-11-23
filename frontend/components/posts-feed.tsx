
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { apiPost, apiPatch, apiDelete, type CurrentUser } from "@/lib/api";
import styles from "./posts-feed.module.css";

type Post = {
	id: number;
	author: string;
	content: string;
	created_at: string;
	updated_at: string;
	likes_count: number;
	is_liked: boolean;
};

type PaginatedPosts = {
    count: number;
    next: string | null;
    previous: string | null;
    results: Post[];
};

type LikeResponse = {
	liked: boolean;
	likes_count: number;
};

type PostsFeedProps = {
	user: CurrentUser;
};

type Comment = {
	id: number;
	user: string;
	content: string;
	created_at: string;
};

export function PostsFeed({ user }: PostsFeedProps) {
	const [posts, setPosts] = useState<Post[]>([]);
	const [nextPageUrl, setNextPageUrl] = useState<string | null>(null);
	const [loadingMore, setLoadingMore] = useState(false);
	const [content, setContent] = useState("");
	const [loadingPosts, setLoadingPosts] = useState(true);
	const [publishing, setPublishing] = useState(false);
	const [likingPostIds, setLikingPostIds] = useState<number[]>([]);
	const [commentsByPost, setCommentsByPost] = useState<
		Record<number, Comment[]>
	>({});

	const [expandedCommentPostIds, setExpandedCommentPostIds] = useState<
		number[]
	>([]);

	const [loadingCommentPostIds, setLoadingCommentPostIds] = useState<
		number[]
	>([]);

	const [commentContentByPost, setCommentContentByPost] = useState<
		Record<number, string>
	>({});

	const [submittingCommentPostIds, setSubmittingCommentPostIds] = useState<
		number[]
	>([]);

	const [deletingCommentIds, setDeletingCommentIds] = useState<number[]>([]);
	const [deletingPostIds, setDeletingPostIds] = useState<number[]>([]);
	const [error, setError] = useState<string | null>(null);
	const [editingPostId, setEditingPostId] = useState<number | null>(null);
	const [editContent, setEditContent] = useState("");
	const [savingEdit, setSavingEdit] = useState(false);

	useEffect(() => {
		const controller = new AbortController();

		async function loadPosts() {
			try {
				const response = await fetch("/api/posts/", {
					credentials: "same-origin",
					cache: "no-store",
					signal: controller.signal,
				});

				if (!response.ok) {
					throw new Error(
						`Failed to load posts. Status: ${response.status}`
					);
				}

				const data: unknown = await response.json();

				if (
					typeof data !== "object" ||
					data === null ||
					!("results" in data) ||
					!Array.isArray(data.results)
				) {
					throw new Error("Invalid posts response.");
				}

				const paginatedData = data as PaginatedPosts;

				setPosts(paginatedData.results);
				setNextPageUrl(paginatedData.next);
			} catch (err) {
				if (err instanceof Error && err.name === "AbortError") {
					return;
				}

				setError(
					err instanceof Error
						? err.message
						: "Something went wrong while loading posts."
				);
			} finally {
				if (!controller.signal.aborted) {
					setLoadingPosts(false);
				}
			}
		}

		loadPosts();

		return () => controller.abort();
	}, [user.id]);
		async function loadMorePosts() {
		if (!nextPageUrl || loadingMore) {
			return;
		}

		setLoadingMore(true);

		try {
			const response = await fetch(nextPageUrl, {
				credentials: "same-origin",
				cache: "no-store",
			});

			if (!response.ok) {
				throw new Error(
					`Failed to load more posts. Status: ${response.status}`
				);
			}

			const data: PaginatedPosts = await response.json();

			setPosts((currentPosts) => [
				...currentPosts,
				...data.results,
			]);

			setNextPageUrl(data.next);
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: "Something went wrong while loading more posts."
			);
		} finally {
			setLoadingMore(false);
		}
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();

		const text = content.trim();

		if (!text || publishing) return;

		setPublishing(true);
		setError(null);

		try {
			const result = await apiPost<Post>("/api/posts/", {
				content: text,
			});

			const newPost = result.data;

			if (!result.ok || result.status !== 201 || !newPost) {
				throw new Error(
					`Failed to publish post. Status: ${result.status}`
				);
			}

			setPosts((currentPosts) => [newPost, ...currentPosts]);
			setContent("");
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: "Something went wrong while publishing."
			);
		} finally {
			setPublishing(false);
		}
	}

	async function handleLike(post: Post) {
		if (likingPostIds.includes(post.id)) return;

		setLikingPostIds((current) => [...current, post.id]);
		setError(null);

		const previousLiked = post.is_liked;
		const previousCount = post.likes_count;

		setPosts((currentPosts) =>
			currentPosts.map((currentPost) =>
				currentPost.id === post.id
					? {
						...currentPost,
						is_liked: !previousLiked,
						likes_count: previousCount + (previousLiked ? -1 : 1),
					}
					: currentPost
			)
		);

		try {
			const result = await apiPost<LikeResponse>(
				`/api/posts/${post.id}/like/`,
				{}
			);

			const data = result.data;

			if (
				!result.ok ||
				result.status !== 200 ||
				!data ||
				typeof data.liked !== "boolean" ||
				typeof data.likes_count !== "number"
			) {
				throw new Error(
					`Failed to update Like. Status: ${result.status}`
				);
			}

			setPosts((currentPosts) =>
				currentPosts.map((currentPost) =>
					currentPost.id === post.id
						? {
							...currentPost,
							is_liked: data.liked,
							likes_count: data.likes_count,
						}
						: currentPost
				)
			);
		} catch (err) {
			setPosts((currentPosts) =>
				currentPosts.map((currentPost) =>
					currentPost.id === post.id
						? {
							...currentPost,
							is_liked: previousLiked,
							likes_count: previousCount,
						}
						: currentPost
				)
			);

			setError(
				err instanceof Error
					? err.message
					: "Something went wrong while updating Like."
			);
		} finally {
			setLikingPostIds((current) =>
				current.filter((id) => id !== post.id)
			);
		}
	}

	async function handleToggleComments(postId: number) {
		const isExpanded = expandedCommentPostIds.includes(postId);

		if (isExpanded) {
			setExpandedCommentPostIds((current) =>
				current.filter((id) => id !== postId)
			);
			return;
		}

		setExpandedCommentPostIds((current) => [...current, postId]);

		// Don't fetch again if comments are already loaded.
		if (commentsByPost[postId] !== undefined) return;

		setLoadingCommentPostIds((current) => [...current, postId]);
		setError(null);

		try {
			const response = await fetch(
				`/api/posts/${postId}/comments/`,
				{
					credentials: "same-origin",
					cache: "no-store",
				}
			);

			if (!response.ok) {
				throw new Error(
					`Failed to load comments. Status: ${response.status}`
				);
			}

			const data: unknown = await response.json();

			if (!Array.isArray(data)) {
				throw new Error("Invalid comments response.");
			}

			setCommentsByPost((current) => ({
				...current,
				[postId]: data as Comment[],
			}));
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: "Something went wrong while loading comments."
			);
		} finally {
			setLoadingCommentPostIds((current) =>
				current.filter((id) => id !== postId)
			);
		}
	}

	async function handleSubmitComment(
		event: FormEvent<HTMLFormElement>,
		postId: number
	) {
		event.preventDefault();

		const content = (commentContentByPost[postId] ?? "").trim();

		if (!content || submittingCommentPostIds.includes(postId)) return;

		setSubmittingCommentPostIds((current) => [...current, postId]);
		setError(null);

		try {
			const result = await apiPost<Comment>(
				`/api/posts/${postId}/comments/`,
				{ content }
			);

			const newComment = result.data;

			if (
				!result.ok ||
				result.status !== 201 ||
				!newComment
			) {
				throw new Error(
					`Failed to publish comment. Status: ${result.status}`
				);
			}

			setCommentsByPost((current) => ({
				...current,
				[postId]: [...(current[postId] ?? []), newComment],
			}));

			setCommentContentByPost((current) => ({
				...current,
				[postId]: "",
			}));
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: "Something went wrong while publishing the comment."
			);
		} finally {
			setSubmittingCommentPostIds((current) =>
				current.filter((id) => id !== postId)
			);
		}
	}

	async function handleDeletePost(postId: number) {
        if (deletingPostIds.includes(postId)) return;

        const confirmed = window.confirm(
                "Are you sure you want to delete this post?"
        );

        if (!confirmed) return;

        setDeletingPostIds((current) => [...current, postId]);
        setError(null);

        try {
                const result = await apiDelete(`/api/posts/${postId}/`);

                if (!result.ok || result.status !== 204) {
                        throw new Error(
                                `Failed to delete post. Status: ${result.status}`
                        );
                }

                setPosts((current) =>
                        current.filter((post) => post.id !== postId)
                );
        } catch (err) {
                setError(
                        err instanceof Error
                                ? err.message
                                : "Something went wrong while deleting the post."
                );
        } finally {
                setDeletingPostIds((current) =>
                        current.filter((id) => id !== postId)
                );
        }
	}
	async function handleDeleteComment(postId: number, commentId: number) {
		if (deletingCommentIds.includes(commentId)) return;

		setDeletingCommentIds((current) => [...current, commentId]);
		setError(null);

		try {
			const result = await apiDelete(
				`/api/posts/${postId}/comments/${commentId}/`
			);

			if (!result.ok || result.status !== 204) {
				throw new Error(
					`Failed to delete comment. Status: ${result.status}`
				);
			}

			setCommentsByPost((current) => ({
				...current,
				[postId]: (current[postId] ?? []).filter(
					(comment) => comment.id !== commentId
				),
			}));
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: "Something went wrong while deleting the comment."
			);
		} finally {
			setDeletingCommentIds((current) =>
				current.filter((id) => id !== commentId)
			);
		}
	}
	function handleStartEdit(post: Post) {
    setEditingPostId(post.id);
    setEditContent(post.content);
    setError(null);
	}
	function handleCancelEdit() {
    setEditingPostId(null);
    setEditContent("");
	}
	async function handleSaveEdit(postId: number) {
		if (savingEdit) return;

		const content = editContent.trim();

		if (!content) {
			setError("Post content cannot be empty.");
			return;
		}

		setSavingEdit(true);
		setError(null);

		try {
			const result = await apiPatch<Post>(
				`/api/posts/${postId}/`,
				{ content }
			);

			if (!result.ok || result.status !== 200 || !result.data) {
				throw new Error(
					`Failed to update post. Status: ${result.status}`
				);
			}

			setPosts((current) =>
				current.map((post) =>
					post.id === postId
						? {
							...post,
							content: result.data!.content,
							updated_at: result.data!.updated_at,
						}
						: post
				)
			);

			handleCancelEdit();
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: "Something went wrong while updating the post."
			);
		} finally {
			setSavingEdit(false);
		}
	}
	return (
		<section className={styles.feed}>
    		<h2 className={styles.title}>Your Feed</h2>

			<form
				onSubmit={handleSubmit}
				className={styles.createPostForm}
			>
				<textarea
					value={content}
					onChange={(event) => setContent(event.target.value)}
					placeholder="What's on your mind?"
					maxLength={5000}
					rows={4}
					disabled={publishing}
					className={styles.postTextarea}
				/>

				<div className={styles.formActions}>
					<button
						type="submit"
						disabled={!content.trim() || publishing}
						className={styles.publishButton}
					>
						{publishing ? "Publishing..." : "Publish"}
					</button>
				</div>
			</form>

			{error && (
				<p
					role="alert"
					className={styles.errorMessage}
				>
					{error}
				</p>
			)}

			{loadingPosts ? (
				<p className={styles.statusMessage}>
					Loading posts...
				</p>
			) : posts.length === 0 ? (
				<p className={styles.statusMessage}>
					No posts yet. Be the first to publish!
				</p>
			) : (
				<div className={styles.postsList}>
					{posts.map((post) => (
						<article
							key={post.id}
							className={styles.postCard}
						>
							<p className={styles.postAuthor}>{post.author}</p>

							{editingPostId === post.id ? (
								<div>
									<textarea
										value={editContent}
										onChange={(e) => setEditContent(e.target.value)}
										disabled={savingEdit}
										className={styles.postTextarea}
										rows={4}
									/>

									<div className={styles.formActions}>
										<button
											type="button"
											onClick={() => handleSaveEdit(post.id)}
											disabled={savingEdit || !editContent.trim()}
											className={styles.publishButton}
										>
											{savingEdit ? "Saving..." : "Save"}
										</button>

										<button
											type="button"
											onClick={handleCancelEdit}
											disabled={savingEdit}
											className={styles.deleteCommentButton}
										>
											Cancel
										</button>
									</div>
								</div>
							) : (
								<p className={styles.postContent}>
									{post.content}
								</p>
							)}

							<div className={styles.postActions}>
								<button
									type="button"
									onClick={() => handleLike(post)}
									disabled={likingPostIds.includes(post.id)}
									aria-pressed={post.is_liked}
									className={`${styles.likeButton} ${
										post.is_liked ? styles.liked : styles.unliked
									}`}	
								>
									{post.is_liked ? "♥ Liked" : "♡ Like"}
								</button>
									{post.author === user.username && (
										<>
											{editingPostId !== post.id && (
												<button
													type="button"
													onClick={() => handleStartEdit(post)}
													className={styles.publishButton}
												>
													Edit
												</button>
											)}

											<button
												type="button"
												onClick={() => handleDeletePost(post.id)}
												disabled={deletingPostIds.includes(post.id) || editingPostId === post.id}
												className={styles.deleteCommentButton}
											>
												{deletingPostIds.includes(post.id)
													? "Deleting..."
													: "Delete"}
											</button>
										</>
									)}

									<span className={styles.likesCount}>
										{post.likes_count}{" "}
										{post.likes_count === 1 ? "Like" : "Likes"}
									</span>	
							</div>
							{/* Comments button */}
							<div className={styles.commentsToggleContainer}>
								<button
									type="button"
									onClick={() => handleToggleComments(post.id)}
									className={styles.commentsToggle}
								>
									{expandedCommentPostIds.includes(post.id)
										? "Hide comments"
										: "View comments"}
								</button>
							</div>

							{/* Comments section */}
							{expandedCommentPostIds.includes(post.id) && (
								<div className={styles.commentsSection}>

									{loadingCommentPostIds.includes(post.id) ? (
										<p className={styles.commentStatus}>
											Loading comments...
										</p>
									) : (
										<>
											{/* Existing comments */}
											<div className={styles.commentsList}>
												{(commentsByPost[post.id] ?? []).length === 0 ? (
													<p className={styles.commentStatus}>
														No comments yet. Start the conversation!
													</p>
												) : (
													(commentsByPost[post.id] ?? []).map((comment) => (
														<div
															key={comment.id}
															className={styles.commentCard}
														>
															<div className={styles.commentHeader}>
																<p className={styles.commentAuthor}>
																	{comment.user}
																</p>	

																{comment.user === user.username && (
																	<button
																		type="button"
																		onClick={() =>
																			handleDeleteComment(post.id, comment.id)
																		}
																		disabled={deletingCommentIds.includes(comment.id)}
																		className={styles.deleteCommentButton}
																	>
																		{deletingCommentIds.includes(comment.id)
																			? "Deleting..."
																			: "Delete"}
																	</button>
																)}
															</div>

															<p className={styles.commentContent}>
																{comment.content}
															</p>

															<p className={styles.commentDate}>
																{new Date(comment.created_at).toLocaleString()}
															</p>
														</div>
													))
												)}
											</div>

											{/* Add a comment */}
											<form
												onSubmit={(event) =>
													handleSubmitComment(event, post.id)
												}
												className={styles.commentForm}
											>
												<textarea
													value={commentContentByPost[post.id] ?? ""}
													onChange={(event) =>
														setCommentContentByPost((current) => ({
															...current,
															[post.id]: event.target.value,
														}))
													}
													placeholder="Write a comment..."
													maxLength={5000}
													rows={2}
													disabled={submittingCommentPostIds.includes(post.id)}
													className={styles.commentTextarea}
												/>

												<div className={styles.formActions}>
													<button
														type="submit"
														disabled={
															!(commentContentByPost[post.id] ?? "").trim() ||
															submittingCommentPostIds.includes(post.id)
														}
														className={styles.commentSubmitButton}
													>
														{submittingCommentPostIds.includes(post.id)
															? "Commenting..."
															: "Comment"}
													</button>
												</div>
											</form>
										</>
									)}
								</div>
							)}

							<p className={styles.postDate}>
								{new Date(post.created_at).toLocaleString()}
							</p>
						</article>
					))}
				</div>
			)}

			{nextPageUrl && (
				<div className={styles.formActions}>
					<button
						type="button"
						onClick={loadMorePosts}
						disabled={loadingMore}
						className={styles.publishButton}
					>
						{loadingMore ? "Loading..." : "Load More"}
					</button>
				</div>
			)}
		</section>
	);
}
