from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.core.cache import cache
from django.test import SimpleTestCase, TestCase, TransactionTestCase
from rest_framework.test import APIClient

from apps.chat.models import ChatBlock, Message
from apps.friends.models import Friendship
from apps.notifications.models import Notification

from .consumers import GameConsumer
from .models import Game
from .rules import RULES, IllegalMove


class RulesTests(SimpleTestCase):
    def play(self, kind, cells):
        rules = RULES[kind]
        board, turn, result = rules.start(), 1, None
        for cell in cells:
            result = rules.play(board, turn, cell)
            board, turn = result.board, result.next_turn
        return result

    def test_tictactoe_win_and_draw(self):
        won = self.play("tictactoe", [0, 3, 1, 4, 2])
        self.assertEqual((won.finished, won.winner, won.line), (True, 1, [0, 1, 2]))
        drawn = self.play("tictactoe", [0, 1, 2, 4, 3, 5, 7, 6, 8])
        self.assertEqual((drawn.finished, drawn.winner), (True, None))

    def test_connect4_falls_and_does_not_wrap_around_rows(self):
        self.assertEqual(self.play("connect4", [3]).last_cell, 38)
        self.assertEqual(self.play("connect4", [3, 3]).last_cell, 31)
        diagonal = self.play("connect4", [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3])
        self.assertEqual(diagonal.winner, 1)
        # 39, 40, 41 end a row and 28 starts another one: not four in a row.
        board = "".join("1" if i in (32, 33, 34) else "2" if i >= 35 else "." for i in range(42))
        self.assertFalse(RULES["connect4"].play(board, 1, 21).finished)

    def test_connect4_full_column(self):
        with self.assertRaises(IllegalMove):
            self.play("connect4", [0] * 7)

    def test_reversi_opening_flips_one(self):
        rules = RULES["reversi"]
        self.assertEqual(rules.moves(rules.start(), 1), [19, 26, 37, 44])
        result = rules.play(rules.start(), 1, 19)
        self.assertEqual((result.board.count("1"), result.board.count("2"), result.next_turn), (4, 1, 2))
        with self.assertRaises(IllegalMove):
            rules.play(rules.start(), 1, 0)

    def test_reversi_skips_a_player_and_ends(self):
        rules = RULES["reversi"]
        # Player 2 keeps one piece in the last row but has no move, so player 1 plays twice.
        board = ".21" + "." * 59 + "21"
        result = rules.play(board, 1, 0)
        self.assertEqual((result.finished, result.next_turn), (False, 1))
        result = rules.play(result.board, 1, 61)
        self.assertEqual((result.finished, result.winner), (True, 1))


class GameApiTests(TestCase):
    def setUp(self):
        cache.clear()
        User = get_user_model()
        self.ann, self.bob, self.eve = (
            User.objects.create_user(username=name, email=f"{name}@example.com", password="pw")
            for name in ("ann", "bob", "eve")
        )
        Friendship.objects.create(sender=self.ann, receiver=self.bob, status=Friendship.Status.ACCEPTED)

    def call(self, user, path="", data=None):
        client = APIClient()
        client.force_authenticate(user)
        url = f"/api/games/{path}"
        return client.get(url) if data is None else client.post(url, data, format="json")

    def invite(self, kind="tictactoe"):
        return self.call(self.ann, data={"kind": kind, "opponent": self.bob.pk})

    def test_invitation_reaches_the_chat_once(self):
        first, second = self.invite(), self.invite()
        self.assertEqual((first.status_code, second.status_code), (201, 200))
        self.assertEqual(first.data["id"], second.data["id"])
        self.assertEqual(Message.objects.get().kind, "game")
        self.assertEqual(Notification.objects.get(recipient=self.bob).event_type, "game_invite")

    def test_only_friends_who_are_not_blocked(self):
        self.assertEqual(self.call(self.ann, data={"kind": "reversi", "opponent": self.eve.pk}).status_code, 403)
        ChatBlock.objects.create(blocker=self.bob, blocked=self.ann)
        self.assertEqual(self.invite().status_code, 403)
        self.assertFalse(Game.objects.exists())

    def test_bad_input(self):
        for data in ({}, {"kind": "chess", "opponent": self.bob.pk}, {"kind": "reversi", "opponent": "x"}):
            self.assertEqual(self.call(self.ann, data=data).status_code, 400)

    def test_full_game(self):
        game = self.invite().data["id"]
        self.assertEqual(self.call(self.ann, f"{game}/accept/", {}).status_code, 409)
        self.assertEqual(self.call(self.ann, f"{game}/move/", {"cell": 0}).status_code, 409)
        self.assertEqual(self.call(self.bob, f"{game}/accept/", {}).data["status"], "active")
        self.assertEqual(self.call(self.bob, f"{game}/move/", {"cell": 0}).status_code, 409)
        for user, cell in ((self.ann, 0), (self.bob, 3), (self.ann, 1), (self.bob, 4)):
            self.assertEqual(self.call(user, f"{game}/move/", {"cell": cell}).status_code, 200)
        for cell in (0, -1, 99, "2", None, True):
            self.assertEqual(self.call(self.ann, f"{game}/move/", {"cell": cell}).status_code, 409)
        last = self.call(self.ann, f"{game}/move/", {"cell": 2}).data
        self.assertEqual((last["status"], last["winner"], last["moves"]), ("finished", 1, []))
        self.assertEqual(self.call(self.bob, f"{game}/move/", {"cell": 8}).status_code, 409)
        self.assertEqual(self.call(self.ann).data["stats"], {"won": 1, "drawn": 0, "lost": 0})
        self.assertEqual(self.call(self.bob).data["stats"], {"won": 0, "drawn": 0, "lost": 1})

    def test_decline_cancel_and_resign(self):
        game = self.invite().data["id"]
        self.assertEqual(self.call(self.bob, f"{game}/leave/", {}).data["status"], "declined")
        game = self.invite().data["id"]
        self.assertEqual(self.call(self.ann, f"{game}/leave/", {}).data["status"], "cancelled")
        game = self.invite().data["id"]
        self.call(self.bob, f"{game}/accept/", {})
        resigned = self.call(self.ann, f"{game}/leave/", {}).data
        self.assertEqual((resigned["status"], resigned["winner"], resigned["resigned"]), ("finished", 2, True))

    def test_strangers_see_nothing(self):
        game = self.invite().data["id"]
        self.assertEqual(self.call(self.eve, f"{game}/").status_code, 404)
        self.assertEqual(self.call(self.eve, f"{game}/accept/", {}).status_code, 404)
        self.assertEqual(APIClient().get("/api/games/").status_code, 403)


class GameSocketTests(TransactionTestCase):
    async def test_anonymous_is_refused(self):
        socket = WebsocketCommunicator(GameConsumer.as_asgi(), "/ws/games/")
        socket.scope["user"] = AnonymousUser()
        self.assertFalse((await socket.connect())[0])
