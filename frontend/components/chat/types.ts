import type { Game } from "@/components/games/types";

type Translate = (key: string, values?: Record<string, string | number>) => string;

export type MessageKind = "text" | "audio" | "image" | "video" | "file" | "game" | "deleted";

export type Contact = {
  /** The other person, or null for a group chat. */
  id: number | null;
  username: string;
  display_name: string;
  avatar: string | null;
  is_online: boolean;
  last_seen?: string | null;
  room_name: string;
  last_message: {
    content: string;
    kind: MessageKind;
    sent_at: string;
    is_me: boolean;
    sender?: string;
  } | null;
  blocked_by_me: boolean;
  blocked_me: boolean;
  unread_count: number;
  is_group: boolean;
  member_count?: number;
};

export type ChatAttachment = { url: string; name: string; size: number; kind: "image" | "video" | "file" };
export type Reaction = { emoji: string; username: string };

export type ChatMessage = {
  id: number;
  username: string;
  avatar?: string | null;
  message: string;
  sent_at: string;
  read_at?: string | null;
  audio_url: string | null;
  audio_duration: number | null;
  deleted: boolean;
  attachment: ChatAttachment | null;
  reply_to: { id: number; username: string; kind: MessageKind; content: string } | null;
  reactions: Reaction[];
  game: Game | null;
};

/** The same list as REACTIONS in the backend. */
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];

const kindLabels: Partial<Record<MessageKind, string>> = {
  audio: "chat.voiceMessage",
  image: "chat.photo",
  video: "chat.video",
  file: "chat.file",
  game: "chat.gameInvite",
  deleted: "chat.deleted",
};

/** One line for a message of any kind. A caption says more than "Photo". */
export function describeMessage(kind: MessageKind, content: string, t: Translate): string {
  const label = kindLabels[kind];
  return content || (label ? t(label) : "");
}

export function messagePreview(message: NonNullable<Contact["last_message"]>, t: Translate): string {
  const sender = message.is_me ? t("common.you") : message.sender;
  return `${sender ? `${sender}: ` : ""}${describeMessage(message.kind, message.content, t)}`;
}

export function messageKind(message: ChatMessage): MessageKind {
  if (message.deleted) return "deleted";
  if (message.audio_url) return "audio";
  if (message.game) return "game";
  return message.attachment?.kind ?? "text";
}

/** The contact list after a new message in one room. */
export function withLastMessage(contacts: Contact[], roomName: string, message: ChatMessage, username?: string) {
  return contacts.map((contact) =>
    contact.room_name === roomName
      ? {
          ...contact,
          last_message: {
            content: message.message,
            kind: messageKind(message),
            sent_at: message.sent_at,
            is_me: message.username === username,
            sender: contact.is_group ? message.username : undefined,
          },
        }
      : contact,
  );
}

export function parseChatMessage(data: object): ChatMessage | null {
  const message = data as ChatMessage;
  return typeof message.id === "number" && typeof message.username === "string" ? message : null;
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function formatFileSize(bytes: number, locale: string): string {
  const [value, unit] = bytes < 1024 * 1024 ? [Math.max(1, bytes / 1024), "kilobyte"] : [bytes / 1024 / 1024, "megabyte"];
  return new Intl.NumberFormat(locale, { style: "unit", unit, maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
}
