from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.core.cache import cache
from django.test import TransactionTestCase, override_settings

from apps.chat.models import ChatBlock
from apps.friends.models import Friendship
from apps.notifications.models import Notification

from .consumers import CallConsumer
from .models import Call

User = get_user_model()


@override_settings(CHANNEL_LAYERS={"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}})
class CallTests(TransactionTestCase):
    def setUp(self):
        cache.clear()
        self.alice, self.bob, self.eve = (
            User.objects.create_user(username=n, email=f"{n}@example.com", password="x") for n in ("alice", "bob", "eve")
        )
        Friendship.objects.create(sender=self.alice, receiver=self.bob, status="accepted")

    def socket(self, user):
        async def app(scope, receive, send):
            scope["user"] = user
            await CallConsumer.as_asgi()(scope, receive, send)

        return WebsocketCommunicator(app, "/ws/calls/")

    async def open(self, user):
        socket = self.socket(user)
        self.assertTrue((await socket.connect())[0])
        return socket

    async def ring(self, video=True):
        alice, bob = await self.open(self.alice), await self.open(self.bob)
        await alice.send_json_to({"type": "start", "to": self.bob.pk, "video": video})
        started, incoming = await alice.receive_json_from(), await bob.receive_json_from()
        self.assertEqual((started["type"], incoming["type"], incoming["video"]), ("started", "incoming", video))
        self.assertEqual(started["id"], incoming["id"])
        return alice, bob, started["id"]

    async def test_anonymous_is_refused(self):
        self.assertFalse((await self.socket(AnonymousUser()).connect())[0])

    async def test_full_call(self):
        alice, bob, call_id = await self.ring()
        other_tab = await self.open(self.bob)
        await bob.send_json_to({"type": "accept", "id": call_id})
        self.assertEqual((await bob.receive_json_from())["type"], "connected")
        self.assertEqual((await alice.receive_json_from())["type"], "accepted")
        self.assertEqual((await other_tab.receive_json_from())["type"], "handled")

        await alice.send_json_to({"type": "signal", "data": {"sdp": "offer"}})
        self.assertEqual((await bob.receive_json_from())["data"], {"sdp": "offer"})
        self.assertTrue(await other_tab.receive_nothing())

        await alice.send_json_to({"type": "end", "id": call_id})
        self.assertEqual((await bob.receive_json_from())["reason"], "ended")
        self.assertEqual((await Call.objects.aget()).status, "ended")
        for socket in (alice, bob, other_tab):
            await socket.disconnect()

    async def test_decline_and_missed(self):
        alice, bob, call_id = await self.ring()
        await bob.send_json_to({"type": "end", "id": call_id})
        self.assertEqual((await alice.receive_json_from())["reason"], "declined")
        await bob.receive_json_from()
        await alice.send_json_to({"type": "start", "to": self.bob.pk})
        await alice.receive_json_from()
        await alice.disconnect()
        await bob.receive_json_from()
        self.assertEqual((await bob.receive_json_from())["reason"], "missed")
        missed = Notification.objects.filter(recipient=self.bob, event_type="call_missed")
        self.assertEqual(await missed.acount(), 1)
        await bob.disconnect()

    async def test_privacy_blocks_and_busy(self):
        eve = await self.open(self.eve)
        await eve.send_json_to({"type": "start", "to": self.bob.pk})
        self.assertEqual((await eve.receive_json_from())["reason"], "not_allowed")
        await Friendship.objects.acreate(sender=self.eve, receiver=self.bob, status="accepted")
        alice, bob, call_id = await self.ring()
        await eve.send_json_to({"type": "start", "to": self.bob.pk})
        self.assertEqual((await eve.receive_json_from())["reason"], "busy")
        # A third person can neither answer nor end someone else's call.
        await eve.send_json_to({"type": "accept", "id": call_id})
        self.assertEqual((await eve.receive_json_from())["type"], "ended")
        await eve.send_json_to({"type": "end", "id": call_id})
        await eve.send_json_to({"type": "signal", "data": {"x": 1}})
        self.assertTrue(await alice.receive_nothing())
        self.assertEqual((await Call.objects.aget()).status, "ringing")
        await alice.send_json_to({"type": "end", "id": call_id})
        await alice.receive_json_from()
        await ChatBlock.objects.acreate(blocker=self.bob, blocked=self.alice)
        await alice.send_json_to({"type": "start", "to": self.bob.pk})
        self.assertEqual((await alice.receive_json_from())["reason"], "unavailable")
        for socket in (alice, bob, eve):
            await socket.disconnect()

    async def test_bad_input_is_ignored(self):
        alice = await self.open(self.alice)
        await alice.send_to(text_data="not json")
        await alice.send_json_to([1])
        await alice.send_json_to({"type": "end", "id": {"a": 1}})
        await alice.send_json_to({"type": "accept", "id": "nope"})
        self.assertEqual((await alice.receive_json_from())["type"], "ended")
        await alice.disconnect()
