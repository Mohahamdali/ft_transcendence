"use client";

import Link from "next/link";
import { Avatar, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import type { Person } from "./types";
import { useFriends } from "./FriendsProvider";
import { useI18n } from "@/lib/i18n";

const smallPrimary = `${primaryButtonClass} w-full !px-3 !py-2`;
const smallSecondary = `${secondaryButtonClass} w-full !px-3 !py-2`;

export default function FriendCard({
  person,
  mode,
  requestId,
}: {
  person: Person;
  mode: "invitation" | "suggestion" | "friend" | "sent";
  requestId?: number;
}) {
  const {
    acceptRequest,
    rejectRequest,
    sendRequest,
    removeFriend,
    cancelRequest,
    dismissSuggestion,
    sentIds,
  } = useFriends();
  const { t } = useI18n();

  const sent = sentIds.includes(person.id);

  return (
    <article className="group relative flex h-full flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center transition hover:z-20 hover:border-brand-200 hover:shadow-md">
      <Link href={`/profile/${person.id}`} aria-label={t("friends.profileLabel", { name: person.name })} className="relative inline-block">
        <Avatar name={person.name} src={person.avatar} className="h-20 w-20 text-3xl ring-0" />
        {mode === "friend" && person.isOnline !== null && person.isOnline !== undefined && (
          <span
            title={person.isOnline ? t("common.online") : t("common.offline")}
            className={`absolute bottom-0.5 end-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-white ${
              person.isOnline ? "bg-emerald-500" : "bg-slate-400"
            }`}
          />
        )}
      </Link>

      <Link
        href={`/profile/${person.id}`}
        className="mt-3 block max-w-full truncate text-sm font-semibold text-brand-900 hover:text-brand-600"
      >
        {person.name}
      </Link>

      <div className="mt-4 w-full space-y-2">
        {mode === "invitation" && (
          <>
            <button
              type="button"
              onClick={() => requestId && void acceptRequest(requestId)}
              className={smallPrimary}
            >
              {t("friends.accept")}
            </button>
            <button
              type="button"
              onClick={() => requestId && void rejectRequest(requestId)}
              className={smallSecondary}
            >
              {t("friends.reject")}
            </button>
          </>
        )}

        {mode === "suggestion" && (
          <>
            <button
              type="button"
              disabled={sent}
              onClick={() => void sendRequest(person.id)}
              className={smallPrimary}
            >
              {sent ? t("friends.sent") : t("friends.add")}
            </button>
            <button
              type="button"
              onClick={() => dismissSuggestion(person.id)}
              className={`${smallSecondary} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
            >
              {t("common.delete")}
            </button>
          </>
        )}

        {mode === "sent" && (
          <>
            <p className="text-xs text-slate-500">{t("friends.pending")}</p>
            <button
              type="button"
              onClick={() => requestId && void cancelRequest(requestId)}
              className={`${smallSecondary} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
            >
              {t("friends.cancel")}
            </button>
          </>
        )}

        {mode === "friend" && (
          <>
            <Link href={`/chat?user=${person.id}`} className={smallPrimary}>
              {t("common.message")}
            </Link>
            <button
              type="button"
              onClick={() => void removeFriend(person.id)}
              className={`${smallSecondary} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
            >
              {t("friends.remove")}
            </button>
          </>
        )}
      </div>
    </article>
  );
}
