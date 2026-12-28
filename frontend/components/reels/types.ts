export type ReelUser = { id: number; username: string; avatar: string | null };

export type Reel = {
  id: number;
  video: string;
  caption: string;
  created_at: string;
  author: ReelUser;
  likes_count: number;
  comments_count: number;
  views_count: number;
  liked: boolean;
};

export type ReelComment = { id: number; content: string; created_at: string; user: ReelUser };

/** `next` goes back to the API as `before`. */
export type Page<T> = { results: T[]; next: number | null };

export const MAX_REEL_BYTES = 50 * 1024 * 1024;
export const MAX_REEL_SECONDS = 90;
