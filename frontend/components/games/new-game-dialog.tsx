"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "@/components/modal";
import { Avatar, primaryButtonClass } from "@/components/ui";
import { apiPost } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { avatarSrc, fetchUserFriends, type UserFriend } from "@/lib/profile";
import { firstError } from "@/lib/use-api";
import { SampleBoard } from "./board";
import { GAME_KINDS, type Game, type GameKind } from "./types";

export function NewGameDialog({
  userId,
  opponentId,
  initialKind = "tictactoe",
  onClose,
  onCreated,
}: {
  userId: number;
  /** Leave out to let the user pick a friend. */
  opponentId?: number;
  initialKind?: GameKind;
  onClose: () => void;
  onCreated: (game: Game) => void;
}) {
  const { t } = useI18n();
  const [kind, setKind] = useState<GameKind>(initialKind);
  const [friends, setFriends] = useState<UserFriend[] | null>(null);
  const [friend, setFriend] = useState<number | undefined>(opponentId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (opponentId !== undefined) return;
    fetchUserFriends(userId).then(
      (data) => setFriends(data.friends),
      () => setFriends([]),
    );
  }, [opponentId, userId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await apiPost<Game>("/api/games/", { kind, opponent: friend }).catch(() => null);
    setBusy(false);
    if (result?.ok && result.data) onCreated(result.data);
    else setError(firstError(result?.data) ?? t("games.error"));
  }

  return (
    <Modal title={t("games.new")} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-slate-600">{t("games.chooseGame")}</legend>
          <div className="grid grid-cols-3 gap-2">
            {GAME_KINDS.map((item) => (
              <label
                key={item}
                className="cursor-pointer rounded-2xl bg-[var(--fill)] p-2.5 text-center transition has-[:checked]:bg-brand-100 has-[:checked]:ring-2 has-[:checked]:ring-brand-600 has-[:focus-visible]:ring-4"
              >
                <input type="radio" name="kind" checked={kind === item} onChange={() => setKind(item)} className="sr-only" />
                <SampleBoard kind={item} className="mx-auto w-16 sm:w-20" />
                <span className="mt-2 block text-xs font-semibold sm:text-sm">{t(`games.${item}`)}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-slate-500">{t(`games.${kind}.rule`)}</p>
        </fieldset>

        {opponentId === undefined && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-slate-600">{t("games.chooseFriend")}</legend>
            {!friends ? (
              <p className="py-3 text-sm text-slate-500">{t("common.loading")}</p>
            ) : !friends.length ? (
              <p className="py-3 text-sm text-slate-500">{t("games.noFriends")}</p>
            ) : (
              <div className="max-h-56 overflow-y-auto">
                {friends.map((item) => (
                  <label key={item.id} className="flex cursor-pointer items-center gap-3 rounded-xl p-2 hover:bg-[var(--fill)]">
                    <Avatar name={item.username} src={avatarSrc(item.avatar)} className="h-9 w-9 text-sm !ring-0" />
                    <span className="min-w-0 flex-1 truncate font-medium">{item.username}</span>
                    <input
                      type="radio"
                      name="friend"
                      checked={friend === item.id}
                      onChange={() => setFriend(item.id)}
                      className="h-5 w-5 accent-brand-600"
                    />
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        )}

        {error && (
          <p role="alert" className="text-sm text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || friend === undefined} className={`${primaryButtonClass} w-full`}>
          {t("games.sendInvite")}
        </button>
      </form>
    </Modal>
  );
}
