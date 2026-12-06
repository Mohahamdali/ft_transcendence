export type MutualFriend = {
  id: string;
  name: string;
};

export type Person = {
  id: string;
  name: string;
  avatar: string | null;
  cover?: string | null;
  bio?: string;
  location?: string;
  dateOfBirth?: string | null;
  mutualCount?: number;
  mutualFriends?: MutualFriend[];
  isOnline?: boolean | null;
};
export type Friendship = {
  id: number; sender: number; sender_username: string;
  receiver: number; receiver_username: string; status: "pending" | "accepted" | "rejected";
};
