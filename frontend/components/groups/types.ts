export type Role = "owner" | "admin" | "member" | "pending";

export type Group = {
  id: number;
  name: string;
  description: string;
  cover: string | null;
  privacy: "public" | "private";
  member_count: number;
  my_role: Role | null;
};

export type Member = { id: number; username: string; avatar: string | null; role: Role };

export function isStaff(role: Role | null) {
  return role === "owner" || role === "admin";
}

/** A colourful stand-in for groups without a cover picture; the same group keeps its colours. */
export function coverStyle(group: Pick<Group, "id" | "name">) {
  const hue = (group.id * 67 + group.name.length * 31) % 360;
  return { background: `linear-gradient(135deg, hsl(${hue} 65% 52%), hsl(${(hue + 50) % 360} 70% 38%))` };
}
