import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q

from apps.chat.services import broadcast_message, create_message, get_direct_conversation, users_cannot_chat
from apps.friends.services import are_friends
from apps.notifications.models import Notification

from .models import Game
from .rules import RULES, IllegalMove

logger = logging.getLogger(__name__)


class GameError(Exception):
    """The reason is a short code that the views turn into a translated sentence."""


def publish(game):
    """Send the new state to every open tab of both players."""
    event = {"type": "game_event", "game": game.payload()}
    for user_id in (game.player1_id, game.player2_id):
        try:
            async_to_sync(get_channel_layer().group_send)(f"games_{user_id}", event)
        except Exception:
            logger.exception("Could not publish game %s", game.pk)


def invite(user, opponent_id, kind):
    """Create a game and post its invitation in the chat. Returns (game, created)."""
    opponent = get_user_model().objects.filter(pk=opponent_id, is_active=True).first()
    if opponent is None or opponent.pk == user.pk or not are_friends(user.pk, opponent.pk):
        raise GameError("friends_only")
    with transaction.atomic():
        # Lock both accounts, always in the same order, so two clicks cannot open two games.
        list(get_user_model().objects.select_for_update().filter(pk__in=[user.pk, opponent.pk]).order_by("pk"))
        existing = (
            Game.objects.with_players()
            .filter(Q(player1=user, player2=opponent) | Q(player1=opponent, player2=user))
            .filter(kind=kind, status__in=Game.OPEN)
            .first()
        )
        if existing:
            return existing, False
        conversation = get_direct_conversation(user, opponent.pk)
        if conversation is None:
            raise GameError("unavailable")
        game = Game.objects.create(kind=kind, player1=user, player2=opponent, board=RULES[kind].start())
        message = create_message(
            conversation.pk,
            user,
            opponent.pk,
            game=game,
            notification={
                "event_type": Notification.EventType.GAME_INVITE,
                "message": f"{user.username} invited you to play a game.",
                "target_url": f"/games/{game.pk}",
            },
        )
        if message is None:
            raise GameError("unavailable")
    broadcast_message(conversation.name, message)
    publish(game)
    return game, True


def _change(user, game_id, change):
    """Lock a game, apply `change(game, player_number)`, save it and tell both players."""
    with transaction.atomic():
        game = Game.objects.of(user).select_for_update().filter(pk=game_id).first()
        if game is None:
            raise Game.DoesNotExist
        change(game, game.number_of(user.pk))
        game.save()
    game = Game.objects.with_players().get(pk=game.pk)
    publish(game)
    return game


def _require(condition, reason="too_late"):
    if not condition:
        raise GameError(reason)


def accept(user, game_id):
    def change(game, player):
        _require(game.status == Game.Status.INVITED and player == 2)
        _require(not users_cannot_chat(game.player1_id, game.player2_id), "unavailable")
        game.status = Game.Status.ACTIVE

    return _change(user, game_id, change)


def leave(user, game_id):
    """Decline or cancel an invitation, or resign a running game."""

    def change(game, player):
        _require(game.status in Game.OPEN)
        if game.status == Game.Status.INVITED:
            game.status = Game.Status.CANCELLED if player == 1 else Game.Status.DECLINED
        else:
            game.status = Game.Status.FINISHED
            game.winner = 3 - player
            game.resigned = True

    return _change(user, game_id, change)


def play(user, game_id, cell):
    def change(game, player):
        _require(game.status == Game.Status.ACTIVE)
        _require(game.turn == player, "not_your_turn")
        _require(not users_cannot_chat(game.player1_id, game.player2_id), "unavailable")
        if type(cell) is not int or not 0 <= cell < len(game.board):
            raise GameError("illegal")
        try:
            result = RULES[game.kind].play(game.board, player, cell)
        except IllegalMove as error:
            raise GameError("illegal") from error
        game.board = result.board
        game.last_cell = result.last_cell
        game.turn = result.next_turn
        game.winner = result.winner
        game.winning_line = result.line
        game.move_count += 1
        if result.finished:
            game.status = Game.Status.FINISHED

    return _change(user, game_id, change)
