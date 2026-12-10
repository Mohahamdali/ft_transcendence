from unittest.mock import patch

from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.test import TransactionTestCase, override_settings

from .consumers import ProfileUpdatesConsumer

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
