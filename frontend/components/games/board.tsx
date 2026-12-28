"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { Game, GameKind } from "./types";

// Spacing uses margins on the cells: a gap in percent would not add to the height of the grid.
const surface: Record<GameKind, string> = {
  tictactoe: "bg-[var(--fill-strong)] p-[2%]",
  connect4: "bg-brand-600 p-[2%]",
  reversi: "bg-[#14532d] p-[1.5%]",
};

/** Colours of player 1 and player 2 in each game. */
const discs: Record<GameKind, [string, string]> = {
  tictactoe: ["text-brand-600", "text-rose-600"],
  connect4: ["bg-[#ffd60a]", "bg-[#ff453a]"],
  reversi: ["bg-[#1d1d1f]", "bg-[#f5f5f7]"],
};

export function Piece({ kind, player, className = "" }: { kind: GameKind; player: 1 | 2; className?: string }) {
  const colour = discs[kind][player - 1];
  if (kind !== "tictactoe") {
    return <span className={`block rounded-full shadow-[inset_0_-2px_4px_rgb(0_0_0/0.25)] ${colour} ${className}`} />;
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" className={`${colour} ${className}`} aria-hidden="true">
      {player === 1 ? <path d="m6 6 12 12M18 6 6 18" /> : <circle cx="12" cy="12" r="6.5" />}
    </svg>
  );
}

/** Draws any of the games. Without `onPlay` it is only a picture. */
export function Board({
  game,
  onPlay,
  className = "",
}: {
  game: Pick<Game, "kind" | "rows" | "columns" | "board" | "moves" | "last_cell" | "winning_line" | "players">;
  onPlay?: (cell: number) => void;
  className?: string;
}) {
  const { t } = useI18n();
  const [hovered, setHovered] = useState<number | null>(null);
  const { kind, columns } = game;
  const falls = kind === "connect4";

  // In the falling game a whole column is one target: find the free cell it leads to.
  const target = (cell: number) =>
    falls ? game.moves.find((move) => move % columns === cell % columns) : game.moves.find((move) => move === cell);
  const preview = onPlay && hovered !== null ? target(hovered) : undefined;

  return (
    <div
      dir="ltr"
      role={onPlay ? "group" : "img"}
      aria-label={`${t("games.board")}: ${t(`games.${kind}`)}`}
      onMouseLeave={() => setHovered(null)}
      className={`grid overflow-hidden rounded-[6%] ${surface[kind]} ${className}`}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {[...game.board].map((mark, cell) => {
        const player = mark === "." ? null : (Number(mark) as 1 | 2);
        const playable = onPlay && target(cell) !== undefined;
        const winning = game.winning_line.includes(cell);
        const hint = playable && (falls ? preview === cell : kind === "reversi" || preview === cell);
        const look = `relative grid aspect-square place-items-center ${
          kind === "tictactoe"
            ? `m-[3%] rounded-[14%] bg-white ${winning ? "!bg-[#d9f7e3]" : ""}`
            : falls
              ? "m-[5%] rounded-full bg-brand-700"
              : "border-b border-r border-[#14532d] bg-[#1f7a45]"
        }`;
        const content = (
          <>
            {player && (
              <Piece
                kind={kind}
                player={player}
                className={`${kind === "tictactoe" ? "h-[78%] w-[78%]" : falls ? "h-full w-full" : "h-[80%] w-[80%]"} ${
                  cell === game.last_cell && onPlay ? (falls ? "game-drop" : "game-pop") : ""
                }`}
              />
            )}
            {!player && hint && (
              <span className={`rounded-full bg-white/35 ${falls ? "h-full w-full" : kind === "reversi" ? "h-1/4 w-1/4" : "h-1/4 w-1/4 !bg-slate-200"}`} />
            )}
            {player && (winning || cell === game.last_cell) && kind !== "tictactoe" && (
              <span className={`absolute rounded-full ${winning ? "inset-[8%] border-[3px] border-white" : "h-[18%] w-[18%] bg-[#0a84ff]"}`} />
            )}
          </>
        );
        if (!onPlay) {
          return (
            <span key={cell} className={look}>
              {content}
            </span>
          );
        }
        const place = t("games.cell", { row: Math.floor(cell / columns) + 1, column: (cell % columns) + 1 });
        return (
          <button
            key={cell}
            type="button"
            aria-disabled={!playable}
            aria-label={player ? `${place}: ${game.players[player - 1].username}` : place}
            onMouseEnter={() => setHovered(cell)}
            onFocus={() => setHovered(cell)}
            onClick={() => {
              const move = target(cell);
              if (move !== undefined) onPlay(move);
            }}
            className={`${look} ${playable ? "cursor-pointer" : "cursor-default"}`}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}

const samples: Record<GameKind, { rows: number; columns: number; board: string }> = {
  tictactoe: { rows: 3, columns: 3, board: "1.2.12..1" },
  connect4: { rows: 4, columns: 4, board: "...." + ".1.." + ".21." + "2121" },
  reversi: { rows: 4, columns: 4, board: "1..." + ".121" + ".212" + "..1." },
};

export function SampleBoard({ kind, className }: { kind: GameKind; className?: string }) {
  return (
    <Board
      game={{ kind, ...samples[kind], moves: [], last_cell: null, winning_line: [], players: [] as never }}
      className={className}
    />
  );
}
