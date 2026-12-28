import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from .rules import RULES


def _player(user):
    profile = getattr(user, "profile", None)
    return {
        "id": user.pk,
        "username": user.username,
        "avatar": profile.avatar.url if profile and profile.avatar else None,
    }


class GameQuerySet(models.QuerySet):
    def of(self, user):
        return self.filter(Q(player1=user) | Q(player2=user))

    def with_players(self):
        return self.select_related("player1__profile", "player2__profile")


class Game(models.Model):
    class Kind(models.TextChoices):
        TICTACTOE = "tictactoe", "Tic-tac-toe"
        CONNECT4 = "connect4", "Four in a row"
        REVERSI = "reversi", "Reversi"

    class Status(models.TextChoices):
        INVITED = "invited", "Invited"
        ACTIVE = "active", "Active"
        FINISHED = "finished", "Finished"
        DECLINED = "declined", "Declined"
        CANCELLED = "cancelled", "Cancelled"

    OPEN = (Status.INVITED, Status.ACTIVE)

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=12, choices=Kind.choices)
    # player1 sent the invitation and moves first.
    player1 = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="games_started")
    player2 = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="games_joined")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.INVITED)
    board = models.CharField(max_length=64)
    turn = models.PositiveSmallIntegerField(default=1)
    winner = models.PositiveSmallIntegerField(null=True, blank=True)
    resigned = models.BooleanField(default=False)
    last_cell = models.PositiveSmallIntegerField(null=True, blank=True)
    winning_line = models.JSONField(default=list, blank=True)
    move_count = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = GameQuerySet.as_manager()

    class Meta:
        ordering = ["-updated_at"]

    def number_of(self, user_id):
        return {self.player1_id: 1, self.player2_id: 2}.get(user_id)

    def payload(self):
        rules = RULES[self.kind]
        return {
            "id": str(self.pk),
            "kind": self.kind,
            "status": self.status,
            "players": [_player(self.player1), _player(self.player2)],
            "rows": rules.rows,
            "columns": rules.columns,
            "board": self.board,
            "turn": self.turn,
            "moves": rules.moves(self.board, self.turn) if self.status == self.Status.ACTIVE else [],
            "winner": self.winner,
            "resigned": self.resigned,
            "last_cell": self.last_cell,
            "winning_line": self.winning_line,
            "move_count": self.move_count,
            "updated_at": self.updated_at.isoformat(),
        }
