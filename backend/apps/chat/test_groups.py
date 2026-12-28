import json

from channels.testing import WebsocketCommunicator
from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.test import APIClient

from apps.friends.models import Friendship
from apps.users.models import UserSettings

from .consumers import ChatConsumer
from .models import Conversation, Message

User = get_user_model()
URL = "/api/chat/groups/"
MEMORY_LAYER = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}


def people(*names):
    return [User.objects.create_user(username=n, email=f"{n}@example.com", password="x") for n in names]


def befriend(first, second):
    Friendship.objects.create(sender=first, receiver=second, status="accepted")


def client_for(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


@override_settings(CHANNEL_LAYERS=MEMORY_LAYER)
class GroupChatApiTests(TestCase):
    def setUp(self):
        cache.clear()
        self.alice, self.bob, self.eve = people("alice", "bob", "eve")
        befriend(self.alice, self.bob)

    def create(self, members=None):
        members = [self.bob.pk] if members is None else members
        return client_for(self.alice).post(URL, {"title": "Team", "member_ids": members}, format="json")

    def test_only_friends_can_be_added(self):
        for members in ([self.eve.pk], [self.bob.pk, self.eve.pk], [], ["x"], [True]):
            self.assertEqual(self.create(members).status_code, 400)
        self.assertFalse(Conversation.objects.exists())
        self.assertEqual(self.create().status_code, 201)

    def test_outsiders_cannot_see_or_change_it(self):
        room = self.create().data["room_name"]
        eve = client_for(self.eve)
        self.assertEqual(eve.get(f"{URL}{room}/").status_code, 404)
        self.assertEqual(eve.patch(f"{URL}{room}/", {"title": "x"}, format="json").status_code, 404)
        self.assertEqual(eve.delete(f"{URL}{room}/members/{self.bob.pk}/").status_code, 404)
        bob = client_for(self.bob)
        self.assertEqual(bob.patch(f"{URL}{room}/", {"title": "x"}, format="json").status_code, 403)
        self.assertEqual(bob.delete(f"{URL}{room}/members/{self.alice.pk}/").status_code, 403)

    def test_contacts_show_unread_count(self):
        room = self.create().data["room_name"]
        Message.objects.create(conversation=Conversation.objects.get(name=room), sender=self.alice, content="hi")
        contacts = client_for(self.bob).get("/api/chat/contacts/").data
        self.assertEqual([(c["is_group"], c["username"], c["unread_count"]) for c in contacts], [(True, "Team", 1)])

    def test_leaving_passes_ownership_then_deletes(self):
        room = self.create().data["room_name"]
        self.assertEqual(client_for(self.alice).delete(f"{URL}{room}/members/{self.alice.pk}/").status_code, 204)
        self.assertEqual(Conversation.objects.get(name=room).owner, self.bob)
        client_for(self.bob).delete(f"{URL}{room}/members/{self.bob.pk}/")
        self.assertFalse(Conversation.objects.filter(name=room).exists())

    def test_message_privacy(self):
        UserSettings.objects.create(user=self.bob, message_privacy="friends")
        self.assertEqual(
            client_for(self.eve).post("/api/chat/conversations/", {"recipient_id": self.bob.pk}, format="json").status_code,
            400,
        )
        self.assertLess(
            client_for(self.alice).post("/api/chat/conversations/", {"recipient_id": self.bob.pk}, format="json").status_code,
            300,
        )


@override_settings(CHANNEL_LAYERS=MEMORY_LAYER)
class GroupChatSocketTests(TransactionTestCase):
    def setUp(self):
        cache.clear()

    def app(self, user, room):
        async def app(scope, receive, send):
            scope.update(user=user, url_route={"kwargs": {"room_name": room}})
            await ChatConsumer.as_asgi()(scope, receive, send)

        return WebsocketCommunicator(app, "/ws/chat/")

    async def test_members_talk_and_a_removed_member_hears_nothing(self):
        alice, bob, eve = await database_sync_to_async(people)("alice", "bob", "eve")
        room = "grp_" + "a" * 32
        conversation = await Conversation.objects.acreate(name=room, title="T", is_group=True, owner=alice)
        await conversation.participants.aadd(alice, bob)
        self.assertFalse((await self.app(eve, room).connect())[0])
        first, second = self.app(alice, room), self.app(bob, room)
        for socket in (first, second):
            self.assertTrue((await socket.connect())[0])
            self.assertEqual((await socket.receive_json_from())["type"], "history")

        await first.send_json_to({"message": "hello"})
        event = await second.receive_json_from()
        self.assertEqual((event["type"], event["message"], event["username"]), ("message", "hello", "alice"))
        await first.receive_json_from()

        await conversation.participants.aremove(bob)
        await first.send_json_to({"message": "secret"})
        output = await second.receive_output()
        self.assertEqual((output["type"], output["code"]), ("websocket.close", 4403))
        self.assertNotIn("secret", json.dumps(output))
        await first.disconnect()
