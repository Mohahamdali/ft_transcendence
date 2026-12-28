"use client";

import { useCurrentAvatar } from "@/components/use-current-avatar";
import type { CurrentUser } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { FeedPostCard, LoadingPosts } from "./index";
import { PostComposer } from "./post-composer";
import styles from "./posts-feed.module.css";
import { usePostsFeed, type UsePostsFeedOptions } from "./use-posts-feed";

/** The posts of one group or one person, with a composer when the viewer may post there. */
export function SimpleFeed({
  user,
  source,
  canPost,
  emptyText,
}: {
  user: CurrentUser;
  source: UsePostsFeedOptions;
  canPost: boolean;
  emptyText: string;
}) {
  const { t } = useI18n();
  const feed = usePostsFeed(user, source);
  const avatarUrl = useCurrentAvatar();

  return (
    <div className={styles.feedColumn}>
      {canPost && (
        <PostComposer
          user={user}
          avatarUrl={avatarUrl}
          content={feed.content}
          files={feed.selectedFiles}
          publishing={feed.publishing}
          uploadProgress={feed.uploadProgress}
          onContentChange={feed.setContent}
          onFilesChange={feed.setSelectedFiles}
          onSubmit={feed.publishPost}
        />
      )}
      {feed.error && (
        <p role="alert" className={styles.error}>
          {feed.error}
        </p>
      )}
      {feed.loadingPosts ? (
        <LoadingPosts />
      ) : feed.posts.length === 0 ? (
        <p className="rounded-3xl bg-white px-6 py-12 text-center text-slate-500 shadow-[var(--card-shadow)]">{emptyText}</p>
      ) : (
        <div className={styles.postsList}>
          {feed.posts.map((post) => (
            <FeedPostCard key={post.id} feed={feed} post={post} user={user} avatarUrl={avatarUrl} />
          ))}
        </div>
      )}
      {feed.nextPageUrl && (
        <div className={styles.loadMore}>
          <button type="button" onClick={feed.loadMorePosts} disabled={feed.loadingMore} className={styles.loadMoreButton}>
            {t(feed.loadingMore ? "posts.loadingMore" : "posts.loadMore")}
          </button>
        </div>
      )}
    </div>
  );
}
