from unittest.mock import patch

from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.test import TransactionTestCase, override_settings
from channels.layers import get_channel_layer

from .consumers import ProfileUpdatesConsumer
from apps.friends.models import Friendship

User = get_user_model()


class FakeRedis:
    def __init__(self):
        self.members = {}

    async def zadd(self, key, values):
        self.members.setdefault(key, {}).update(values)

    async def zrem(self, key, member):
        self.members.setdefault(key, {}).pop(member, None)

    async def zremrangebyscore(self, key, minimum, maximum):
        cutoff = float(maximum)
        self.members[key] = {
            member: score
            for member, score in self.members.get(key, {}).items()
            if score > cutoff
        }

    async def expire(self, key, seconds):
        return True

    async def zcard(self, key):
        return len(self.members.get(key, {}))

    async def aclose(self):
        return None


class ProfileUpdatesConsumerTests(TransactionTestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="profile_socket",
            email="profile_socket@example.com",
            password="test-password",
        )

    @staticmethod
    def socket_app(user):
        async def app(scope, receive, send):
            scope["user"] = user
            await ProfileUpdatesConsumer.as_asgi()(scope, receive, send)

        return app

    @database_sync_to_async
    def is_online(self):
        return User.objects.values_list("is_online", flat=True).get(pk=self.user.pk)

    @database_sync_to_async
    def create_friend_and_stranger(self):
        friend = User.objects.create_user(
            username="profile_friend",
            email="profile_friend@example.com",
            password="test-password",
        )
        stranger = User.objects.create_user(
            username="profile_stranger",
            email="profile_stranger@example.com",
            password="test-password",
        )
        Friendship.objects.create(
            sender=self.user,
            receiver=friend,
            status=Friendship.Status.ACCEPTED,
        )
        return friend, stranger

    async def test_anonymous_connections_are_rejected(self):
        with override_settings(
            CHANNEL_LAYERS={
                "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
            }
        ):
            socket = WebsocketCommunicator(
                self.socket_app(AnonymousUser()), "/ws/profile-updates/"
            )
            self.assertFalse((await socket.connect())[0])

    async def test_profile_presence_tracks_multiple_tabs(self):
        redis = FakeRedis()
        with override_settings(
            CHANNEL_LAYERS={
                "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
            }
        ):
            with patch("apps.core.consumers.Redis.from_url", return_value=redis):
                first = WebsocketCommunicator(
                    self.socket_app(self.user), "/ws/profile-updates/"
                )
                second = WebsocketCommunicator(
                    self.socket_app(self.user), "/ws/profile-updates/"
                )
                self.assertTrue((await first.connect())[0])
                self.assertTrue((await first.receive_json_from())["is_online"])
                self.assertTrue((await second.connect())[0])
                await first.receive_json_from()
                await second.receive_json_from()

                await first.disconnect()
                self.assertTrue((await second.receive_json_from())["is_online"])
                self.assertTrue(await self.is_online())

                await second.disconnect()
                self.assertFalse(await self.is_online())

    async def test_presence_and_friendship_events_are_limited_to_the_users_involved(self):
        friend, stranger = await self.create_friend_and_stranger()
        redis = FakeRedis()
        with override_settings(
            CHANNEL_LAYERS={
                "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
            }
        ):
            with patch("apps.core.consumers.Redis.from_url", return_value=redis):
                owner_socket = WebsocketCommunicator(
                    self.socket_app(self.user), "/ws/profile-updates/"
                )
                friend_socket = WebsocketCommunicator(
                    self.socket_app(friend), "/ws/profile-updates/"
                )
                stranger_socket = WebsocketCommunicator(
                    self.socket_app(stranger), "/ws/profile-updates/"
                )
                self.assertTrue((await owner_socket.connect())[0])
                self.assertTrue((await friend_socket.connect())[0])
                self.assertTrue((await stranger_socket.connect())[0])

                await owner_socket.receive_json_from()
                await owner_socket.receive_json_from()
                await friend_socket.receive_json_from()
                await stranger_socket.receive_json_from()

                layer = get_channel_layer()
                await layer.group_send(
                    ProfileUpdatesConsumer.GROUP_NAME,
                    {
                        "type": "user_status",
                        "user_id": self.user.pk,
                        "is_online": True,
                    },
                )
                self.assertEqual(
                    (await owner_socket.receive_json_from())["user_id"], self.user.pk
                )
                self.assertEqual(
                    (await friend_socket.receive_json_from())["user_id"], self.user.pk
                )
                self.assertTrue(await stranger_socket.receive_nothing(timeout=0.05))

                await layer.group_send(
                    ProfileUpdatesConsumer.GROUP_NAME,
                    {
                        "type": "friends.changed",
                        "user_ids": [self.user.pk, friend.pk],
                    },
                )
                self.assertEqual(
                    (await owner_socket.receive_json_from())["type"], "friends.changed"
                )
                self.assertEqual(
                    (await friend_socket.receive_json_from())["type"], "friends.changed"
                )
                self.assertTrue(await stranger_socket.receive_nothing(timeout=0.05))

                await owner_socket.disconnect()
                await friend_socket.disconnect()
                await stranger_socket.disconnect()


class ProtectedMediaTests(TransactionTestCase):
    def setUp(self):
        import tempfile

        self.media_dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.media_dir.cleanup)
        import os

        os.makedirs(os.path.join(self.media_dir.name, "avatars"))
        with open(os.path.join(self.media_dir.name, "avatars", "me.png"), "wb") as file:
            file.write(b"png")
        self.user = User.objects.create_user(
            username="mediauser", email="media@example.test", password="test-password-123"
        )

    def get(self, path):
        with override_settings(MEDIA_ROOT=self.media_dir.name):
            return self.client.get(path)

    def test_visitor_is_refused(self):
        response = self.get("/media/avatars/me.png")
        self.assertEqual(response.status_code, 401)
        self.assertNotIn("X-Accel-Redirect", response)

    def test_logged_in_user_gets_the_file_through_nginx(self):
        self.client.force_login(self.user)
        response = self.get("/media/avatars/me.png")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["X-Accel-Redirect"], "/protected-media/avatars/me.png")
        self.assertEqual(response["Content-Type"], "image/png")

    def test_missing_and_outside_files_are_not_found(self):
        self.client.force_login(self.user)
        self.assertEqual(self.get("/media/avatars/none.png").status_code, 404)
        self.assertEqual(self.get("/media/../../etc/passwd").status_code, 404)
        self.assertEqual(self.get("/media/avatars").status_code, 404)
