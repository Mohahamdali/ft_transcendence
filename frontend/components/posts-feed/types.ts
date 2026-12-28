export type Reaction = "liked" | "haha" | "sad" | "angry";
export type ReactionCounts = Record<Reaction, number>;

export const REACTIONS: {
	value: Reaction;
	label: string;
	emoji: string;
}[] = [
	{ value: "liked", label: "Like", emoji: "❤️" },
	{ value: "haha", label: "Haha", emoji: "😂" },
	{ value: "sad", label: "Sad", emoji: "😢" },
	{ value: "angry", label: "Angry", emoji: "😠" },
];

export type Attachment = {
	id: number;
	file_name: string;
	file_type: string;
	file_size: number;
	url: string;
};

export type Post = {
	id: number;
	author: string;
	author_id: number;
	author_avatar: string | null;
	content: string;
	created_at: string;
	updated_at: string;
	reaction_counts: ReactionCounts;
	my_reaction: Reaction | null;
	comment_count: number;
	is_saved: boolean;
	group: { id: number; name: string } | null;
	can_delete: boolean;
	attachments: Attachment[];
};

export type Comment = {
	id: number;
	user: string;
	user_id: number;
	user_avatar: string | null;
	parent: number | null;
	content: string;
	created_at: string;
	like_count: number;
	is_liked: boolean;
};

export type FeedFilter = "all" | "friends" | "saved";

export type PaginatedPosts = {
	count: number;
	next: string | null;
	previous: string | null;
	results: Post[];
};

export type ReactionResponse = {
	reaction: Reaction | null;
	reaction_counts: ReactionCounts;
};
