import json
from unittest.mock import patch

from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.test import APIClient, APITestCase

from apps.friends.models import Friendship
from apps.posts.models import Post
from .consumers import NotificationConsumer
from .models import Notification
from .services import create_notification


User = get_user_model()


class NotificationApiTests(APITestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            username="alice",
            email="alice@example.test",
            password="test-password-123",
        )
        self.bob = User.objects.create_user(
            username="bob",
            email="bob@example.test",
            password="test-password-123",
        )
        self.other = User.objects.create_user(
            username="other",
            email="other@example.test",
            password="test-password-123",
        )

    def create_notification(self, recipient=None, actor=None, message="A post was updated."):
        return Notification.objects.create(
            recipient=recipient or self.alice,
            actor=actor or self.bob,
            event_type=Notification.EventType.POST_UPDATED,
            message=message,
            target_url="/posts",
        )

    def test_api_requires_authentication(self):
        response = self.client.get("/api/notifications/")
        self.assertEqual(response.status_code, 403)
        response = self.client.get("/api/notifications/unread-count/")
        self.assertEqual(response.status_code, 403)

    def test_list_filters_are_recipient_scoped_and_paginated(self):
        unread = self.create_notification()
        read = self.create_notification(message="A comment was added.")
        read.is_read = True
        read.save(update_fields=["is_read"])
        self.create_notification(recipient=self.other)

        self.client.force_authenticate(self.alice)
        response = self.client.get("/api/notifications/?unread=true&page_size=1")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], unread.pk)
        self.assertEqual(response.data["results"][0]["actor_username"], "bob")
        self.assertNotIn("email", response.data["results"][0])

        read_response = self.client.get("/api/notifications/?unread=false")
        self.assertEqual(read_response.data["count"], 1)

    def test_invalid_unread_filter_is_rejected(self):
        self.client.force_authenticate(self.alice)
        response = self.client.get("/api/notifications/?unread=yes")
        self.assertEqual(response.status_code, 400)

    def test_read_update_and_bulk_read_are_limited_to_current_user(self):
        own = self.create_notification()
        someone_elses = self.create_notification(recipient=self.other)
        self.client.force_authenticate(self.alice)

        response = self.client.patch(
            f"/api/notifications/{own.pk}/",
            {"is_read": True},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["is_read"])

        forbidden = self.client.patch(
            f"/api/notifications/{someone_elses.pk}/",
            {"is_read": True},
            format="json",
        )
        self.assertEqual(forbidden.status_code, 404)

        invalid = self.client.patch(
            f"/api/notifications/{own.pk}/",
            {"is_read": "sometimes"},
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)

        self.create_notification(message="Unread again.")
        response = self.client.post("/api/notifications/read-all/", {}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["updated"], 1)
        self.assertEqual(
            Notification.objects.filter(recipient=self.alice, is_read=False).count(),
            0,
        )

    def test_unread_count_is_private_to_current_user(self):
        self.create_notification()
        self.create_notification(recipient=self.other)
        self.client.force_authenticate(self.alice)
        response = self.client.get("/api/notifications/unread-count/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"count": 1})

    def test_post_creation_notifies_accepted_friends(self):
        Friendship.objects.create(
            sender=self.alice,
            receiver=self.bob,
            status=Friendship.Status.ACCEPTED,
        )
        self.client.force_authenticate(self.alice)
        response = self.client.post(
            "/api/posts/",
            {"content": "A new post"},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        notification = Notification.objects.get(recipient=self.bob)
        self.assertEqual(notification.event_type, Notification.EventType.POST_CREATED)
        self.assertEqual(notification.actor, self.alice)

    def test_comment_reaction_post_update_and_delete_create_notifications(self):
        post = Post.objects.create(author=self.alice, content="Original content")

        self.client.force_authenticate(self.bob)
        like_response = self.client.post(
            f"/api/posts/{post.pk}/like/",
            {"reaction": "liked"},
            format="json",
        )
        self.assertEqual(like_response.status_code, 200)
        comment_response = self.client.post(
            f"/api/posts/{post.pk}/comments/",
            {"content": "A useful comment"},
            format="json",
        )
        self.assertEqual(comment_response.status_code, 201)
        comment_id = comment_response.data["id"]
        self.assertEqual(
            Notification.objects.filter(
                recipient=self.alice,
                event_type=Notification.EventType.POST_LIKED,
            ).count(),
            1,
        )
        self.assertEqual(
            Notification.objects.filter(
                recipient=self.alice,
                event_type=Notification.EventType.COMMENT_CREATED,
            ).count(),
            1,
        )

        self.client.delete(f"/api/posts/{post.pk}/comments/{comment_id}/")
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.alice,
                event_type=Notification.EventType.COMMENT_DELETED,
            ).exists()
        )

        self.client.force_authenticate(self.alice)
        self.client.patch(
            f"/api/posts/{post.pk}/",
            {"content": "Updated content"},
            format="json",
        )
        self.client.delete(f"/api/posts/{post.pk}/")
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.bob,
                event_type=Notification.EventType.POST_UPDATED,
            ).exists()
        )
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.bob,
                event_type=Notification.EventType.POST_DELETED,
            ).exists()
        )

    def test_friend_request_lifecycle_notifies_the_other_person(self):
        self.client.force_authenticate(self.alice)
        sent = self.client.post(
            "/api/friends/send-request/",
            {"receiver_id": self.bob.pk},
            format="json",
        )
        self.assertEqual(sent.status_code, 201)
        request_id = sent.data["id"]
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.bob,
                event_type=Notification.EventType.FRIEND_REQUEST,
            ).exists()
        )

        self.client.force_authenticate(self.bob)
        accepted = self.client.post(
            f"/api/friends/accept-request/{request_id}/",
            {},
            format="json",
        )
        self.assertEqual(accepted.status_code, 200)
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.alice,
                event_type=Notification.EventType.FRIEND_REQUEST_ACCEPTED,
            ).exists()
        )

        self.client.force_authenticate(self.alice)
        removed = self.client.post(
            "/api/friends/remove/",
            {"friend_id": self.bob.pk},
            format="json",
        )
        self.assertEqual(removed.status_code, 200)
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.bob,
                event_type=Notification.EventType.FRIEND_REMOVED,
            ).exists()
        )


class NotificationServiceTests(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            username="alice", email="alice@example.test", password="pw"
        )

    def test_actor_does_not_receive_own_notification(self):
        result = create_notification(
            recipient=self.alice,
            actor=self.alice,
            event_type=Notification.EventType.POST_CREATED,
            message="A post was created.",
        )
        self.assertIsNone(result)
        self.assertFalse(Notification.objects.exists())

    @patch("apps.notifications.services.publish_notification")
    def test_notification_is_persisted_and_delivery_is_deferred_to_commit(self, publish):
        with self.captureOnCommitCallbacks(execute=True):
            notification = create_notification(
                recipient=self.alice,
                actor=None,
                event_type=Notification.EventType.POST_DELETED,
                message="A post was deleted.",
            )
        self.assertTrue(Notification.objects.filter(pk=notification.pk).exists())
        publish.assert_called_once_with(notification.pk)


class NotificationConsumerTests(TransactionTestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            username="alice", email="alice@example.test", password="pw"
        )
        self.bob = User.objects.create_user(
            username="bob", email="bob@example.test", password="pw"
        )

    def make_socket_app(self, user):
        async def app(scope, receive, send):
            scope["user"] = user
            await NotificationConsumer.as_asgi()(scope, receive, send)

        return app

    @database_sync_to_async
    def send_friend_request(self):
        client = APIClient()
        client.force_authenticate(self.alice)
        response = client.post(
            "/api/friends/send-request/",
            {"receiver_id": self.bob.pk},
            format="json",
        )
        return response.status_code

    async def test_only_authenticated_user_can_connect_and_receive_own_events(self):
        with override_settings(
            CHANNEL_LAYERS={
                "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
            }
        ):
            anonymous = WebsocketCommunicator(
                self.make_socket_app(None), "/ws/notifications/"
            )
            accepted, _ = await anonymous.connect()
            self.assertFalse(accepted)

            socket = WebsocketCommunicator(
                self.make_socket_app(self.alice), "/ws/notifications/"
            )
            other_socket = WebsocketCommunicator(
                self.make_socket_app(self.bob), "/ws/notifications/"
            )
            accepted, _ = await socket.connect()
            self.assertTrue(accepted)
            other_accepted, _ = await other_socket.connect()
            self.assertTrue(other_accepted)

            await database_sync_to_async(create_notification)(
                recipient=self.alice,
                actor=self.bob,
                event_type=Notification.EventType.POST_LIKED,
                message="Bob reacted to your post.",
                target_url="/posts",
            )
            event = json.loads(await socket.receive_from())
            self.assertEqual(event["type"], "notification")
            self.assertEqual(event["notification"]["actor_username"], "bob")
            self.assertTrue(await other_socket.receive_nothing(timeout=0.05))

            await socket.disconnect()
            await other_socket.disconnect()

    async def test_friend_request_is_pushed_to_connected_recipient(self):
        with override_settings(
            CHANNEL_LAYERS={
                "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
            }
        ):
            socket = WebsocketCommunicator(
                self.make_socket_app(self.bob), "/ws/notifications/"
            )
            self.assertTrue((await socket.connect())[0])

            self.assertEqual(await self.send_friend_request(), 201)
            event = json.loads(await socket.receive_from())
            self.assertEqual(event["type"], "notification")
            self.assertEqual(
                event["notification"]["event_type"],
                Notification.EventType.FRIEND_REQUEST,
            )
            self.assertEqual(event["notification"]["actor_username"], "alice")
            await socket.disconnect()


class MissingActionNotificationTests(TransactionTestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            username="alice", email="alice_missing@example.test", password="test-password-123"
        )
        self.bob = User.objects.create_user(
            username="bob", email="bob_missing@example.test", password="test-password-123"
        )
        self.client = APIClient()

    def events(self, user):
        return list(
            Notification.objects.filter(recipient=user).values_list("event_type", flat=True)
        )

    def test_profile_update_notifies_friends_only(self):
        stranger = User.objects.create_user(
            username="stranger", email="stranger_missing@example.test", password="test-password-123"
        )
        Friendship.objects.create(
            sender=self.alice, receiver=self.bob, status=Friendship.Status.ACCEPTED
        )
        self.client.force_authenticate(self.alice)
        response = self.client.patch("/api/profile/me/", {"bio": "new bio"}, format="multipart")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.events(self.bob), [Notification.EventType.PROFILE_UPDATED])
        self.assertEqual(self.events(stranger), [])

    def test_block_and_unblock_notify_only_the_blocker(self):
        self.client.force_authenticate(self.alice)
        self.assertEqual(self.client.post(f"/api/chat/blocks/{self.bob.pk}/").status_code, 200)
        self.assertEqual(self.client.post(f"/api/chat/blocks/{self.bob.pk}/").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/chat/blocks/{self.bob.pk}/").status_code, 204)
        self.assertEqual(self.client.delete(f"/api/chat/blocks/{self.bob.pk}/").status_code, 204)
        self.assertEqual(
            sorted(self.events(self.alice)),
            [Notification.EventType.USER_BLOCKED, Notification.EventType.USER_UNBLOCKED],
        )
        self.assertEqual(self.events(self.bob), [])
        notification = Notification.objects.get(event_type=Notification.EventType.USER_BLOCKED)
        self.assertEqual(notification.actor, self.bob)

    async def test_chat_message_notifies_receiver_only_when_not_in_the_conversation(self):
        from apps.chat.consumers import ChatConsumer
        from apps.chat.models import Conversation
        from apps.chat.services import direct_room_name

        room_name = direct_room_name(self.alice.pk, self.bob.pk)

        @database_sync_to_async
        def create_conversation():
            conversation = Conversation.objects.create(name=room_name)
            conversation.participants.add(self.alice, self.bob)

        @database_sync_to_async
        def message_events():
            return list(
                Notification.objects.filter(
                    recipient=self.bob, event_type=Notification.EventType.MESSAGE_RECEIVED
                ).values_list("actor_id", flat=True)
            )

        await create_conversation()

        def socket_for(user):
            async def app(scope, receive, send):
                scope["user"] = user
                scope["url_route"] = {"kwargs": {"room_name": room_name}}
                await ChatConsumer.as_asgi()(scope, receive, send)

            return WebsocketCommunicator(app, f"/ws/chat/{room_name}/")

        with override_settings(
            CHANNEL_LAYERS={"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}
        ):
            alice_socket = socket_for(self.alice)
            connected, _ = await alice_socket.connect()
            self.assertTrue(connected)
            await alice_socket.receive_json_from()

            await alice_socket.send_json_to({"type": "message", "message": "hello"})
            await alice_socket.receive_json_from()
            self.assertEqual(await message_events(), [self.alice.pk])

            bob_socket = socket_for(self.bob)
            connected, _ = await bob_socket.connect()
            self.assertTrue(connected)
            while (await bob_socket.receive_json_from(timeout=2))["type"] != "history":
                pass
            while not await alice_socket.receive_nothing(timeout=0.5):
                await alice_socket.receive_json_from()

            await alice_socket.send_json_to({"type": "message", "message": "are you there"})
            await alice_socket.receive_json_from()
            self.assertEqual(await message_events(), [self.alice.pk])

            await bob_socket.disconnect()
            await alice_socket.send_json_to({"type": "message", "message": "bye"})
            while (await alice_socket.receive_json_from())["type"] != "message":
                pass
            self.assertEqual(await message_events(), [self.alice.pk, self.alice.pk])
            await alice_socket.disconnect()
