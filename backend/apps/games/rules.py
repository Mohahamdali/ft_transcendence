"""The rules of each board game, without any database code.

A board is a string with one character per cell, row by row: "." is empty,
"1" belongs to the player who sent the invitation and "2" to the other one.
"""
from dataclasses import dataclass, field

EMPTY = "."
DIRECTIONS = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


class IllegalMove(ValueError):
    pass


@dataclass
class Result:
    board: str
    last_cell: int
    next_turn: int
    finished: bool = False
    winner: int | None = None  # None with finished=True is a draw
    line: list[int] = field(default_factory=list)


def other(player):
    return 3 - player


def _put(board, cells, player):
    cells = set(cells)
    return "".join(str(player) if index in cells else mark for index, mark in enumerate(board))


class LineGame:
    """Put `length` marks in a row to win. With `gravity`, marks fall down their column."""

    def __init__(self, rows, columns, length, gravity=False):
        self.rows, self.columns, self.length, self.gravity = rows, columns, length, gravity

    def start(self):
        return EMPTY * (self.rows * self.columns)

    def moves(self, board, player):
        empty = [index for index, mark in enumerate(board) if mark == EMPTY]
        if not self.gravity:
            return empty
        return [i for i in empty if i + self.columns >= len(board) or board[i + self.columns] != EMPTY]

    def play(self, board, player, cell):
        if self.gravity:
            # Any cell of a column means "drop in this column".
            column = cell % self.columns
            cell = next((i for i in self.moves(board, player) if i % self.columns == column), -1)
        if cell not in self.moves(board, player):
            raise IllegalMove
        board = _put(board, [cell], player)
        line = self.winning_line(board, player, cell)
        full = EMPTY not in board
        return Result(board, cell, other(player), bool(line) or full, player if line else None, line)

    def winning_line(self, board, player, cell):
        row, column = divmod(cell, self.columns)
        for down, right in ((0, 1), (1, 0), (1, 1), (1, -1)):
            line = [cell]
            for step in (1, -1):
                r, c = row + down * step, column + right * step
                while 0 <= r < self.rows and 0 <= c < self.columns and board[r * self.columns + c] == str(player):
                    line.append(r * self.columns + c)
                    r, c = r + down * step, c + right * step
            if len(line) >= self.length:
                return sorted(line)
        return []


class Reversi:
    rows = columns = 8

    def start(self):
        return _put(_put(EMPTY * 64, [28, 35], 1), [27, 36], 2)

    def flips(self, board, player, cell):
        if board[cell] != EMPTY:
            return []
        row, column = divmod(cell, 8)
        flipped = []
        for down, right in DIRECTIONS:
            run = []
            r, c = row + down, column + right
            while 0 <= r < 8 and 0 <= c < 8 and board[r * 8 + c] == str(other(player)):
                run.append(r * 8 + c)
                r, c = r + down, c + right
            if run and 0 <= r < 8 and 0 <= c < 8 and board[r * 8 + c] == str(player):
                flipped += run
        return flipped

    def moves(self, board, player):
        return [cell for cell in range(64) if self.flips(board, player, cell)]

    def play(self, board, player, cell):
        flipped = self.flips(board, player, cell) if 0 <= cell < 64 else []
        if not flipped:
            raise IllegalMove
        board = _put(board, [cell, *flipped], player)
        # A player who cannot move is skipped; the game ends when nobody can.
        for next_player in (other(player), player):
            if self.moves(board, next_player):
                return Result(board, cell, next_player)
        first, second = board.count("1"), board.count("2")
        winner = None if first == second else 1 if first > second else 2
        return Result(board, cell, other(player), True, winner)


RULES = {
    "tictactoe": LineGame(3, 3, 3),
    "connect4": LineGame(6, 7, 4, gravity=True),
    "reversi": Reversi(),
}
