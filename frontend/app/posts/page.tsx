
"use client";

import { useCurrentUser } from "@/components/use-current-user";
import { PostsFeed } from "@/components/posts-feed";

export default function PostsPage() {
  const { user, loading } = useCurrentUser();

  if (loading) {
    return (
      <p className="p-8 text-center">
        Loading...
      </p>
    );
  }

  if (!user) {
    return (
      <p className="p-8 text-center">
        Please log in to see posts.
      </p>
    );
  }

  return (
    <main className="p-6">
      <PostsFeed user={user} />
    </main>
  );
}
