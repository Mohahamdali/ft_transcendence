"use client";

import Link from "next/link";
import { useState } from "react";
import { apiPost } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { firstError } from "@/lib/use-api";
import { Board } from "./board";
import { useLiveGame } from "./game-socket";
import { gameStatusText, isMyTurn, playerNumber, type Game } from "./types";

const button = "rounded-full px-4 py-2 text-sm font-semibold transition disabled:opacity-50";

/** A game as shown in a chat and in the list of games. It follows the game live. */
export function GameCard({ game: initial, userId, onChanged }: { game: Game; userId: number; onChanged?: (game: Game) => void }) {
  const { t } = useI18n();
  const [game, update] = useLiveGame(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invited = game.status === "invited" && playerNumber(game, userId) === 2;
  const myTurn = isMyTurn(game, userId);

  async function answer(action: "accept" | "leave") {
    setBusy(true);
    setError(null);
    const result = await apiPost<Game>(`/api/games/${game.id}/${action}/`).catch(() => null);
    setBusy(false);
    if (result?.ok && result.data) {
      update(result.data);
      onChanged?.(result.data);
    } else setError(firstError(result?.data) ?? t("games.error"));
  }

  return (
    <div className="w-full rounded-2xl bg-white p-3 text-brand-900 shadow-[var(--card-shadow)]">
      <div className="flex items-center gap-3">
        <Board game={game} className="w-20 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t(`games.${game.kind}`)}</p>
          <p className={`text-sm [overflow-wrap:anywhere] ${myTurn ? "font-semibold text-brand-600" : "text-slate-500"}`}>
            {gameStatusText(game, userId, t)}
          </p>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-rose-600">
          {error}
        </p>
      )}
      {invited ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" disabled={busy} onClick={() => void answer("accept")} className={`${button} bg-brand-600 text-white hover:bg-brand-700`}>
            {t("games.accept")}
          </button>
          <button type="button" disabled={busy} onClick={() => void answer("leave")} className={`${button} bg-[var(--fill)] hover:bg-[var(--fill-strong)]`}>
            {t("games.decline")}
          </button>
        </div>
      ) : (
        (game.status === "invited" || game.status === "active" || game.status === "finished") && (
          <Link
            href={`/games/${game.id}`}
            className={`${button} mt-3 block text-center ${myTurn ? "bg-brand-600 text-white hover:bg-brand-700" : "bg-[var(--fill)] hover:bg-[var(--fill-strong)]"}`}
          >
            {t("games.open")}
          </Link>
        )
      )}
    </div>
  );
}
