export type Person = { id: string; name: string; avatar: string | null };
export type Friendship = {
  id: number; sender: number; sender_username: string;
  receiver: number; receiver_username: string; status: "pending" | "accepted" | "rejected";
};
