"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { SampleBoard } from "@/components/games/board";
import { GameCard } from "@/components/games/game-card";
import { useGameEvents } from "@/components/games/game-socket";
import { NewGameDialog } from "@/components/games/new-game-dialog";
import { GAME_KINDS, type Game, type GameKind } from "@/components/games/types";
import { EmptyNote, PageLoading } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import { useI18n } from "@/lib/i18n";
import { useApi } from "@/lib/use-api";

type GameList = { open: Game[]; recent: Game[]; stats: { won: number; drawn: number; lost: number } };

export default function GamesPage() {
  const { user, loading } = useCurrentUser();
  const { t } = useI18n();
  const router = useRouter();
  const { data, failed, reload } = useApi<GameList>(user ? "/api/games/" : null);
  const [dialog, setDialog] = useState<GameKind | null>(null);
  const known = data?.open;

  // A card follows its own game; the lists only change when one starts or ends.
  const onGame = useCallback(
    (game: Game) => {
      const open = game.status === "invited" || game.status === "active";
      if (open !== Boolean(known?.some((item) => item.id === game.id))) reload();
    },
    [known, reload],
  );
  useGameEvents(onGame, reload);

  if (loading || (user && !data && !failed)) return <PageLoading label={t("common.loading")} />;
  if (!user) return <EmptyNote>{t("chat.loginToSeeMessages")}</EmptyNote>;

  return (
    <main className="space-y-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{t("games.title")}</h1>
        <p className="mt-1 text-slate-500">{t("games.intro")}</p>
      </header>

      <ul className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        {GAME_KINDS.map((kind, index) => (
          <li key={kind} className="rise" style={{ animationDelay: `${index * 50}ms` }}>
            <button
              type="button"
              onClick={() => setDialog(kind)}
              className="group flex h-full w-full items-center gap-4 rounded-3xl bg-white p-4 text-start shadow-[var(--card-shadow)] transition hover:shadow-lg sm:flex-col sm:items-stretch sm:p-5"
            >
              <SampleBoard kind={kind} className="w-24 shrink-0 transition duration-300 group-hover:scale-105 sm:mx-auto sm:w-32" />
              <span className="min-w-0 sm:text-center">
                <span className="block text-lg font-semibold">{t(`games.${kind}`)}</span>
                <span className="block text-sm text-slate-500">{t(`games.${kind}.rule`)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {failed || !data ? (
        <EmptyNote>{t("games.error")}</EmptyNote>
      ) : (
        <>
          <section>
            <h2 className="mb-3 text-xl font-bold">{t("games.playing")}</h2>
            {data.open.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {data.open.map((game) => (
                  <GameCard key={game.id} game={game} userId={user.id} />
                ))}
              </div>
            ) : (
              <EmptyNote>{t("games.none")}</EmptyNote>
            )}
          </section>

          {data.recent.length > 0 && (
            <section>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xl font-bold">{t("games.recent")}</h2>
                <dl className="flex gap-4 text-sm text-slate-500">
                  {(["won", "drawn", "lost"] as const).map((key) => (
                    <div key={key} className="flex gap-1.5">
                      <dt>{t(`games.${key}`)}</dt>
                      <dd className="font-semibold tabular-nums text-brand-900">{data.stats[key]}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {data.recent.map((game) => (
                  <GameCard key={game.id} game={game} userId={user.id} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {dialog && (
        <NewGameDialog
          userId={user.id}
          initialKind={dialog}
          onClose={() => setDialog(null)}
          onCreated={(game) => router.push(`/games/${game.id}`)}
        />
      )}
    </main>
  );
}
