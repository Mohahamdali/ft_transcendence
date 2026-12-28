import tempfile
from types import SimpleNamespace
from unittest.mock import AsyncMock

from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.test import Client, TestCase, TransactionTestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from apps.chat.consumers import ChatConsumer
from apps.chat.models import ChatBlock, Conversation, Message
from apps.chat.services import direct_room_name, other_user_id_from_room

User = get_user_model()


class ChatModelTests(TestCase):
    def setUp(self):
        self.user1 = User.objects.create_user(
            username="u1", email="u1@example.com", password="pw"
        )
        self.user2 = User.objects.create_user(
            username="u2", email="u2@example.com", password="pw"
        )
        self.conv = Conversation.objects.create(
            name=direct_room_name(self.user1.pk, self.user2.pk)
        )
        self.conv.participants.add(self.user1, self.user2)

    def test_message_creation_and_ordering(self):
        msg1 = Message.objects.create(
            conversation=self.conv, sender=self.user1, content="First"
        )
        msg2 = Message.objects.create(
            conversation=self.conv, sender=self.user2, content="Second"
        )

        self.assertEqual(self.conv.messages.count(), 2)
        self.assertEqual(list(self.conv.messages.all()), [msg1, msg2])
        self.assertIn("u1", str(msg1))
        self.assertEqual(str(self.conv), self.conv.name)

    def test_duplicate_blocks_are_rejected(self):
        ChatBlock.objects.create(blocker=self.user1, blocked=self.user2)
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                ChatBlock.objects.create(blocker=self.user1, blocked=self.user2)

    def test_room_name_must_be_canonical_and_use_valid_ids(self):
        self.assertIsNone(
            other_user_id_from_room(
                f"dm_{self.user2.pk}_{self.user1.pk}", self.user1.pk
            )
        )
        self.assertIsNone(other_user_id_from_room("dm_1_9223372036854775808", 1))


class ChatRestApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.alice = User.objects.create_user(
            username="alice", email="alice@example.com", password="pw"
        )
        self.bob = User.objects.create_user(
            username="bob", email="bob@example.com", password="pw"
        )
        self.charlie = User.objects.create_user(
            username="charlie", email="charlie@example.com", password="pw"
        )
        self.room_name = direct_room_name(self.alice.pk, self.bob.pk)
        self.conv = Conversation.objects.create(name=self.room_name)
        self.conv.participants.add(self.alice, self.bob)
        Message.objects.create(
            conversation=self.conv, sender=self.alice, content="Coucou Bob"
        )

    def test_unauthenticated_access_denied(self):
        res = self.client.get("/api/chat/contacts/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        res = self.client.get(f"/api/chat/messages/{self.room_name}/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_contacts_include_stable_room_and_block_status(self):
        empty_room = direct_room_name(self.alice.pk, self.charlie.pk)
        empty_conversation = Conversation.objects.create(name=empty_room)
        empty_conversation.participants.add(self.alice, self.charlie)

        self.client.force_authenticate(user=self.alice)
        res = self.client.get("/api/chat/contacts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        bob_contact = next(item for item in res.data if item["id"] == self.bob.pk)
        self.assertEqual(bob_contact["room_name"], self.room_name)
        self.assertFalse(bob_contact["blocked_by_me"])
        self.assertFalse(bob_contact["blocked_me"])
        self.assertEqual(bob_contact["last_message"]["content"], "Coucou Bob")
        self.assertEqual(
            self.client.get("/api/chat/conversations/").data[0]["name"],
            self.room_name,
        )

    def test_messages_history_is_available_to_participants(self):
        self.client.force_authenticate(user=self.bob)
        res = self.client.get(f"/api/chat/messages/{self.room_name}/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["content"], "Coucou Bob")
        self.assertEqual(res.data[0]["sender_username"], "alice")
        self.assertIsNone(res.data[0]["read_at"])

    def test_nonparticipant_cannot_read_history(self):
        self.client.force_authenticate(user=self.charlie)
        res = self.client.get(f"/api/chat/messages/{self.room_name}/")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_conversation_creation_requires_a_recipient(self):
        self.client.force_authenticate(user=self.alice)
        res = self.client.post(
            "/api/chat/conversations/",
            {"recipient_id": self.bob.pk},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["name"], self.room_name)

        res = self.client.post(
            "/api/chat/conversations/",
            {"name": "dm_alice_charlie"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            self.client.post(
                "/api/chat/conversations/",
                {"recipient_id": self.alice.pk},
                format="json",
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_starting_an_existing_conversation_does_not_duplicate_it(self):
        self.client.force_authenticate(user=self.alice)
        first = self.client.post(
            "/api/chat/conversations/",
            {"recipient_id": self.bob.pk},
            format="json",
        )
        second = self.client.post(
            "/api/chat/conversations/",
            {"recipient_id": self.bob.pk},
            format="json",
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        self.assertEqual(first.data["id"], second.data["id"])
        self.assertEqual(Conversation.objects.filter(name=self.room_name).count(), 1)

    def test_explicitly_started_empty_conversation_is_listed(self):
        self.client.force_authenticate(user=self.alice)
        res = self.client.post(
            "/api/chat/conversations/",
            {"recipient_id": self.charlie.pk},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        conversation = Conversation.objects.get(name=res.data["name"])
        self.assertTrue(conversation.explicitly_started)
        contact = next(
            item
            for item in self.client.get("/api/chat/contacts/").data
            if item["id"] == self.charlie.pk
        )
        self.assertIsNone(contact["last_message"])

    def test_user_search_matches_display_name_and_excludes_self(self):
        self.bob.first_name = "Robert"
        self.bob.last_name = "Example"
        self.bob.save(update_fields=["first_name", "last_name"])
        self.client.force_authenticate(user=self.alice)

        res = self.client.get("/api/chat/users/search/?q=Robert%20Example")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["id"], self.bob.pk)
        self.assertEqual(res.data[0]["display_name"], "Robert Example")
        self.assertNotIn("email", res.data[0])
        self.assertNotIn("bio", res.data[0])

        self.assertEqual(
            self.client.get("/api/chat/users/search/?q=alice").data,
            [],
        )
        self.assertEqual(
            self.client.get("/api/chat/users/search/?q=%20%20").data,
            [],
        )

    def test_search_disables_messaging_when_either_user_blocked(self):
        ChatBlock.objects.create(blocker=self.bob, blocked=self.alice)
        self.client.force_authenticate(user=self.alice)

        res = self.client.get("/api/chat/users/search/?q=bob")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertFalse(res.data[0]["can_message"])

    def test_blocking_prevents_new_access_and_can_be_reversed(self):
        self.client.force_authenticate(user=self.alice)
        res = self.client.post(f"/api/chat/blocks/{self.bob.pk}/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        contact = next(
            item
            for item in self.client.get("/api/chat/contacts/").data
            if item["id"] == self.bob.pk
        )
        self.assertTrue(contact["blocked_by_me"])
        self.assertEqual(
            self.client.get(f"/api/chat/messages/{self.room_name}/").status_code,
            status.HTTP_404_NOT_FOUND,
        )

        res = self.client.delete(f"/api/chat/blocks/{self.bob.pk}/")
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(
            self.client.get(f"/api/chat/messages/{self.room_name}/").status_code,
            status.HTTP_200_OK,
        )

    def test_users_cannot_block_themselves(self):
        self.client.force_authenticate(user=self.alice)
        res = self.client.post(f"/api/chat/blocks/{self.alice.pk}/")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_unread_count_ignores_messages_already_read(self):
        reader = User.objects.create_user("count_reader", "count_reader@example.com", "x")
        writer = User.objects.create_user("count_writer", "count_writer@example.com", "x")
        room = Conversation.objects.create(name=direct_room_name(reader.pk, writer.pk), explicitly_started=True)
        room.participants.add(reader, writer)
        Message.objects.create(conversation=room, sender=writer, content="old", read_at=timezone.now())
        Message.objects.create(conversation=room, sender=reader, content="answer", read_at=timezone.now())
        Message.objects.create(conversation=room, sender=writer, content="new")
        self.client.force_login(reader)
        contacts = self.client.get("/api/chat/contacts/").json()
        self.assertEqual([item["unread_count"] for item in contacts], [1])


class ChatConsumerUnitTests(TransactionTestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            username="alice",
            email="alice_consumer@example.com",
            password="pw",
        )
        self.bob = User.objects.create_user(
            username="bob",
            email="bob_consumer@example.com",
            password="pw",
        )
        self.charlie = User.objects.create_user(
            username="charlie",
            email="charlie_consumer@example.com",
            password="pw",
        )
        self.room_name = direct_room_name(self.alice.pk, self.bob.pk)
        self.conv = Conversation.objects.create(name=self.room_name)
        self.conv.participants.add(self.alice, self.bob)
        self.consumer = ChatConsumer()

    def make_socket_app(self, user):
        async def app(scope, receive, send):
            scope["user"] = user
            scope["url_route"] = {"kwargs": {"room_name": self.room_name}}
            await ChatConsumer.as_asgi()(scope, receive, send)

        return app

    @database_sync_to_async
    def conversation_exists(self, room_name):
        return Conversation.objects.filter(name=room_name).exists()

    @database_sync_to_async
    def create_block(self):
        ChatBlock.objects.create(blocker=self.alice, blocked=self.bob)

    async def test_only_room_participants_can_join(self):
        conversation = await self.consumer.get_conversation(
            self.alice, self.room_name
        )
        self.assertEqual(conversation["id"], self.conv.pk)

        denied = await self.consumer.get_conversation(
            self.charlie, self.room_name
        )
        self.assertIsNone(denied)

    async def test_websocket_does_not_create_conversations(self):
        room_name = direct_room_name(self.alice.pk, self.charlie.pk)
        conversation = await self.consumer.get_conversation(self.alice, room_name)
        self.assertIsNone(conversation)
        self.assertFalse(await self.conversation_exists(room_name))

    async def test_websocket_rejects_anonymous_and_nonparticipants(self):
        with override_settings(
            CHANNEL_LAYERS={
                "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
            }
        ):
            anonymous_socket = WebsocketCommunicator(
                self.make_socket_app(AnonymousUser()), "/ws/chat/"
            )
            accepted, _ = await anonymous_socket.connect()
            self.assertFalse(accepted)

            stranger_socket = WebsocketCommunicator(
                self.make_socket_app(self.charlie), "/ws/chat/"
            )
            accepted, _ = await stranger_socket.connect()
            self.assertFalse(accepted)

            participant_socket = WebsocketCommunicator(
                self.make_socket_app(self.alice), "/ws/chat/"
            )
            accepted, _ = await participant_socket.connect()
            self.assertTrue(accepted)
            history = await participant_socket.receive_json_from()
            self.assertEqual(history["type"], "history")
            await participant_socket.disconnect()

    async def test_websocket_delivers_messages_typing_and_read_receipts(self):
        with override_settings(
            CHANNEL_LAYERS={
                "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
            }
        ):
            alice_socket = WebsocketCommunicator(
                self.make_socket_app(self.alice), "/ws/chat/"
            )
            bob_socket = WebsocketCommunicator(
                self.make_socket_app(self.bob), "/ws/chat/"
            )
            self.assertTrue((await alice_socket.connect())[0])
            self.assertTrue((await bob_socket.connect())[0])
            await alice_socket.receive_json_from()
            await bob_socket.receive_json_from()

            await alice_socket.send_json_to({"message": "Hello Bob"})
            alice_message = await alice_socket.receive_json_from()
            bob_message = await bob_socket.receive_json_from()
            self.assertEqual(alice_message["type"], "message")
            self.assertEqual(bob_message["message"], "Hello Bob")
            self.assertEqual(alice_message["id"], bob_message["id"])
            self.assertEqual(
                (await alice_socket.receive_json_from())["type"],
                "read_receipt",
            )
            self.assertEqual(
                (await bob_socket.receive_json_from())["type"],
                "read_receipt",
            )

            await alice_socket.send_json_to(
                {"type": "typing", "is_typing": True}
            )
            typing_event = await bob_socket.receive_json_from()
            self.assertEqual(typing_event["type"], "typing")
            self.assertEqual(typing_event["username"], "alice")

            await alice_socket.disconnect()
            await bob_socket.disconnect()

    async def test_message_is_sent_before_read_receipt_database_update(self):
        sent_events = []
        self.consumer.scope = {"user": self.bob}
        self.consumer.conversation_id = self.conv.pk
        self.consumer.other_user_id = self.alice.pk
        self.consumer.room_group_name = f"chat_{self.room_name}"
        self.consumer.channel_layer = SimpleNamespace(group_send=AsyncMock())
        self.consumer.is_blocked = AsyncMock(return_value=False)

        async def send_event(event):
            sent_events.append(event["type"])

        async def mark_message_read(*args):
            self.assertEqual(sent_events, ["message"])
            return True

        self.consumer.send_event = send_event
        self.consumer.mark_message_read = mark_message_read
        await self.consumer.chat_message(
            {
                "id": 1,
                "message": "Fast delivery",
                "username": self.alice.username,
                "created_at": "12:00",
                "sender_id": self.alice.pk,
            }
        )
        self.assertEqual(sent_events, ["message"])
        self.consumer.channel_layer.group_send.assert_awaited_once()

    async def test_save_history_and_read_receipt(self):
        saved = await self.consumer.save_message(
            self.conv.pk, self.alice, self.bob.pk, "Salut Bob!"
        )
        self.assertIsNotNone(saved["id"])

        history = await self.consumer.get_last_messages(self.conv.pk)
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]["username"], "alice")
        self.assertEqual(history[0]["message"], "Salut Bob!")
        self.assertIsNone(history[0]["read_at"])

        marked = await self.consumer.mark_message_read(
            self.conv.pk, self.bob, saved["id"]
        )
        self.assertTrue(marked)
        history = await self.consumer.get_last_messages(self.conv.pk)
        self.assertIsNotNone(history[0]["read_at"])

    async def test_blocked_user_cannot_send(self):
        await self.create_block()
        saved = await self.consumer.save_message(
            self.conv.pk,
            self.alice,
            self.bob.pk,
            "Should not be delivered",
        )
        self.assertIsNone(saved)


WEBM = b"\x1a\x45\xdf\xa3" + b"\x00" * 64


class VoiceMessageTests(TestCase):
    def setUp(self):
        self.media = tempfile.TemporaryDirectory()
        self.addCleanup(self.media.cleanup)
        settings = override_settings(
            MEDIA_ROOT=self.media.name,
            CHANNEL_LAYERS={"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}},
        )
        settings.enable()
        self.addCleanup(settings.disable)
        cache.clear()
        self.alice, self.bob, self.charlie = (
            User.objects.create_user(username=name, email=f"{name}@voice.com", password="pw")
            for name in ("alice", "bob", "charlie")
        )
        self.room = direct_room_name(self.alice.pk, self.bob.pk)
        self.conv = Conversation.objects.create(name=self.room)
        self.conv.participants.add(self.alice, self.bob)
        self.client = APIClient()
        self.client.force_authenticate(self.alice)

    def send(self, content=WEBM, duration=5, name="evil.html"):
        return self.client.post(
            f"/api/chat/messages/{self.room}/voice/",
            {"audio": SimpleUploadedFile(name, content, "text/html"), "duration": duration},
            format="multipart",
        )

    def test_voice_message_is_saved_and_listed(self):
        res = self.send()
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertRegex(res.data["audio_url"], r"^/media/chat/voice/[0-9a-f]{32}\.webm$")
        self.assertEqual(res.data["audio_duration"], 5)
        listed = self.client.get(f"/api/chat/messages/{self.room}/").data[0]
        self.assertEqual(listed["audio_url"], res.data["audio_url"])
        self.assertTrue(self.client.get("/api/chat/contacts/").data[0]["last_message"]["is_audio"])
        self.assertEqual(self.bob.notifications.get().event_type, "message_received")

    def test_only_participants_can_open_the_recording(self):
        url = self.send().data["audio_url"]
        for user, expected in ((self.alice, 200), (self.bob, 200), (self.charlie, 404)):
            browser = Client()
            browser.force_login(user)
            self.assertEqual(browser.get(url).status_code, expected)
            self.assertEqual(browser.get(url.replace("/media/", "/media/posts/../")).status_code, expected)
        self.assertEqual(Client().get(url).status_code, 401)

    def test_invalid_recordings_are_rejected(self):
        self.assertEqual(self.send(content=b"<html></html>").status_code, 400)
        self.assertEqual(self.send(content=WEBM + b"0" * (4 * 1024 * 1024)).status_code, 400)
        for duration in (0, 301, "abc"):
            self.assertEqual(self.send(duration=duration).status_code, 400)
        self.assertEqual(self.conv.messages.count(), 0)

    def test_strangers_and_blocked_users_cannot_send(self):
        self.client.force_authenticate(self.charlie)
        self.assertEqual(self.send().status_code, 404)
        ChatBlock.objects.create(blocker=self.bob, blocked=self.alice)
        self.client.force_authenticate(self.alice)
        self.assertEqual(self.send().status_code, 404)
