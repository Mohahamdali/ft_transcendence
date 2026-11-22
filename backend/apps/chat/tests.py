from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from django.test import TestCase, TransactionTestCase
from rest_framework import status
from rest_framework.test import APIClient
from apps.chat.models import Conversation, Message
from apps.chat.consumers import ChatConsumer

User = get_user_model()


class ChatModelTests(TestCase):
    def setUp(self):
        self.user1 = User.objects.create_user(
            username="u1", email="u1@example.com", password="pw"
        )
        self.user2 = User.objects.create_user(
            username="u2", email="u2@example.com", password="pw"
        )
        self.conv = Conversation.objects.create(name="dm_u1_u2")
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
        self.assertEqual(str(self.conv), "dm_u1_u2")


class ChatRestApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.alice = User.objects.create_user(
            username="alice", email="alice@example.com", password="pw"
        )
        self.bob = User.objects.create_user(
            username="bob", email="bob@example.com", password="pw"
        )
        self.conv = Conversation.objects.create(name="dm_alice_bob")
        self.conv.participants.add(self.alice, self.bob)
        Message.objects.create(
            conversation=self.conv, sender=self.alice, content="Coucou Bob"
        )

    def test_unauthenticated_access_denied(self):
        res = self.client.get("/api/chat/contacts/")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_contacts_list(self):
        self.client.force_authenticate(user=self.alice)
        res = self.client.get("/api/chat/contacts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["username"], "bob")
        self.assertEqual(res.data[0]["last_message"]["content"], "Coucou Bob")

    def test_messages_history(self):
        self.client.force_authenticate(user=self.bob)
        res = self.client.get("/api/chat/messages/dm_alice_bob/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["content"], "Coucou Bob")
        self.assertEqual(res.data[0]["sender_username"], "alice")


class ChatConsumerUnitTests(TransactionTestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            username="alice", email="alice_consumer@example.com", password="pw"
        )
        self.bob = User.objects.create_user(
            username="bob", email="bob_consumer@example.com", password="pw"
        )
        self.consumer = ChatConsumer()

    @database_sync_to_async
    def get_user_online_status(self, user_id):
        return User.objects.filter(id=user_id).values_list("is_online", flat=True).first()

    async def test_save_and_retrieve_messages(self):
        saved = await self.consumer.save_message("dm_alice_bob", self.alice, "Salut Bob!")
        self.assertIsNotNone(saved["id"])

        history = await self.consumer.get_last_messages("dm_alice_bob")
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]["username"], "alice")
        self.assertEqual(history[0]["message"], "Salut Bob!")

    async def test_online_status_toggle(self):
        await self.consumer.set_online_status(self.alice, True)
        is_online = await self.get_user_online_status(self.alice.id)
        self.assertTrue(is_online)

        await self.consumer.set_online_status(self.alice, False)
        is_online = await self.get_user_online_status(self.alice.id)
        self.assertFalse(is_online)
