"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { CurrentUser } from "@/lib/api";
import { FileTextIcon } from "@/components/icons";
import { useCurrentAvatar } from "@/components/use-current-avatar";
import { useI18n } from "@/lib/i18n";
import { FeedPostCard } from "./index";
import { usePostsFeed } from "./use-posts-feed";
import styles from "./posts-feed.module.css";

/** One post on its own page, with its comments open (where notifications lead). */
export function SinglePost({ user, postId }: { user: CurrentUser; postId: string }) {
	const feed = usePostsFeed(user, { postId });
	const avatarUrl = useCurrentAvatar();
	const { t } = useI18n();
	const post = feed.posts[0];
	const openedComments = useRef<number | null>(null);

	useEffect(() => {
		if (!post || openedComments.current === post.id) return;
		openedComments.current = post.id;
		if (!feed.expandedCommentPostIds.includes(post.id)) void feed.toggleComments(post.id);
	}, [post, feed]);

	return (
		<section className={styles.feed}>
			<Link href="/" className={styles.backLink}>
				<span aria-hidden="true" className="rtl:rotate-180">
					←
				</span>
				{t("posts.backToFeed")}
			</Link>

			{feed.error && (
				<p role="alert" className={styles.error}>
					{feed.error}
				</p>
			)}

			{feed.loadingPosts ? (
				<div className={styles.postSkeleton} role="status" aria-label={t("posts.loading")}>
					<span className={styles.skeletonAvatar} />
					<span className={styles.skeletonLines} />
					<span className={styles.skeletonBlock} />
				</div>
			) : post ? (
				<FeedPostCard feed={feed} post={post} user={user} avatarUrl={avatarUrl} />
			) : (
				!feed.error && (
					<div className={styles.emptyState}>
						<div className={styles.emptyStateIcon} aria-hidden="true">
							<FileTextIcon className="h-7 w-7" />
						</div>
						<h1>{t("posts.notFound")}</h1>
						<p>{t("posts.notFoundHint")}</p>
					</div>
				)
			)}
		</section>
	);
}
