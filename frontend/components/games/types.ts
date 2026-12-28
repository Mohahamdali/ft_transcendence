export type GameKind = "tictactoe" | "connect4" | "reversi";
export const GAME_KINDS: GameKind[] = ["tictactoe", "connect4", "reversi"];

export type Player = { id: number; username: string; avatar: string | null };

export type Game = {
  id: string;
  kind: GameKind;
  status: "invited" | "active" | "finished" | "declined" | "cancelled";
  /** The first player sent the invitation and moves first. */
  players: [Player, Player];
  rows: number;
  columns: number;
  /** One character per cell: ".", "1" or "2". */
  board: string;
  turn: 1 | 2;
  /** Cells the player whose turn it is may choose. */
  moves: number[];
  winner: 1 | 2 | null;
  resigned: boolean;
  last_cell: number | null;
  winning_line: number[];
  move_count: number;
  updated_at: string;
};

export function playerNumber(game: Game, userId: number): 1 | 2 {
  return game.players[0].id === userId ? 1 : 2;
}

export function opponentOf(game: Game, userId: number): Player {
  return game.players[game.players[0].id === userId ? 1 : 0];
}

export function isMyTurn(game: Game, userId: number): boolean {
  return game.status === "active" && game.turn === playerNumber(game, userId);
}

export function gameStatusText(
  game: Game,
  userId: number,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  const me = playerNumber(game, userId);
  const values = { username: opponentOf(game, userId).username };
  if (game.status === "invited") return t(me === 1 ? "games.status.waiting" : "games.status.invited", values);
  if (game.status === "active") return t(game.turn === me ? "games.status.yourTurn" : "games.status.theirTurn", values);
  if (game.status !== "finished") return t(`games.status.${game.status}`);
  if (game.winner === null) return t("games.status.drawn");
  if (game.winner === me) return t(game.resigned ? "games.status.wonResigned" : "games.status.won", values);
  return t(game.resigned ? "games.status.youResigned" : "games.status.lost", values);
}
