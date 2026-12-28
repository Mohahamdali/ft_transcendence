"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Board, Piece } from "@/components/games/board";
import { newest, useGameEvents } from "@/components/games/game-socket";
import { gameStatusText, isMyTurn, opponentOf, playerNumber, type Game } from "@/components/games/types";
import { Avatar, EmptyNote, PageLoading, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import { apiPost } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { firstError, useApi } from "@/lib/use-api";

export default function GamePage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useCurrentUser();
  const { t } = useI18n();
  const router = useRouter();
  const { data: game, setData, failed, reload } = useApi<Game>(user ? `/api/games/${id}/` : null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = useCallback(
    (next: Game) => {
      if (next.id === id) setData((current) => (current ? newest(next, current) : next));
    },
    [id, setData],
  );
  useGameEvents(update, reload);

  if (!loading && !user) return <EmptyNote>{t("chat.loginToSeeMessages")}</EmptyNote>;
  if (failed && !game) {
    return (
      <EmptyNote>
        {t("games.notFound")}{" "}
        <Link href="/games" className="font-semibold text-brand-600 hover:underline">
          {t("games.all")}
        </Link>
      </EmptyNote>
    );
  }
  if (!game || !user) return <PageLoading label={t("common.loading")} />;

  const me = playerNumber(game, user.id);
  const opponent = opponentOf(game, user.id);
  const myTurn = isMyTurn(game, user.id);

  async function act(action: "move" | "accept" | "leave", body?: object) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setConfirming(false);
    const result = await apiPost<Game>(`/api/games/${id}/${action}/`, body).catch(() => null);
    setBusy(false);
    if (result?.ok && result.data) update(result.data);
    else {
      setError(firstError(result?.data) ?? t("games.error"));
      reload();
    }
  }

  async function rematch() {
    if (!game || busy) return;
    setBusy(true);
    setError(null);
    const result = await apiPost<Game>("/api/games/", { kind: game.kind, opponent: opponent.id }).catch(() => null);
    setBusy(false);
    if (result?.ok && result.data) router.push(`/games/${result.data.id}`);
    else setError(firstError(result?.data) ?? t("games.error"));
  }

  return (
    <main className="mx-auto max-w-xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t(`games.${game.kind}`)}</h1>
        <Link href="/games" className="text-sm font-semibold text-brand-600 hover:underline">
          {t("games.all")}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {game.players.map((player, index) => {
          const number = (index + 1) as 1 | 2;
          const active = game.status === "active" && game.turn === number;
          return (
            <div
              key={player.id}
              className={`flex min-w-0 items-center gap-2.5 rounded-2xl bg-white p-3 shadow-[var(--card-shadow)] transition ${
                active ? "ring-2 ring-brand-600" : ""
              }`}
            >
              <Avatar name={player.username} src={player.avatar} className="h-10 w-10 text-sm !ring-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{number === me ? t("common.you") : player.username}</span>
                {game.kind === "reversi" && (
                  <span className="text-sm tabular-nums text-slate-500">
                    {[...game.board].filter((mark) => mark === String(number)).length}
                  </span>
                )}
              </span>
              <Piece kind={game.kind} player={number} className="h-6 w-6 shrink-0" />
            </div>
          );
        })}
      </div>

      <p
        role="status"
        className={`my-4 text-center text-lg font-semibold ${
          myTurn || (game.status === "finished" && game.winner === me) ? "text-brand-600" : "text-slate-600"
        }`}
      >
        {gameStatusText(game, user.id, t)}
      </p>

      <Board
        game={busy || !myTurn ? { ...game, moves: [] } : game}
        onPlay={(cell) => void act("move", { cell })}
        className={`mx-auto w-full ${game.kind === "tictactoe" ? "max-w-sm" : "max-w-md"} ${
          game.status === "active" || game.status === "finished" ? "" : "opacity-60"
        }`}
      />

      {error && (
        <p role="alert" className="mt-4 text-center text-sm text-rose-600">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {game.status === "invited" && me === 2 && (
          <>
            <button type="button" disabled={busy} onClick={() => void act("accept")} className={primaryButtonClass}>
              {t("games.accept")}
            </button>
            <button type="button" disabled={busy} onClick={() => void act("leave")} className={secondaryButtonClass}>
              {t("games.decline")}
            </button>
          </>
        )}
        {game.status === "invited" && me === 1 && (
          <button type="button" disabled={busy} onClick={() => void act("leave")} className={secondaryButtonClass}>
            {t("games.cancel")}
          </button>
        )}
        {game.status === "active" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => (confirming ? void act("leave") : setConfirming(true))}
            onBlur={() => setConfirming(false)}
            className={`${secondaryButtonClass} !text-rose-600`}
          >
            {t(confirming ? "games.resignConfirm" : "games.resign")}
          </button>
        )}
        {!["invited", "active"].includes(game.status) && (
          <button type="button" disabled={busy} onClick={() => void rematch()} className={primaryButtonClass}>
            {t("games.rematch")}
          </button>
        )}
        <Link href={`/chat?user=${opponent.id}`} className={secondaryButtonClass}>
          {t("games.chat")}
        </Link>
      </div>
    </main>
  );
}
