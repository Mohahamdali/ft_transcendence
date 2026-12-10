import time

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import timezone
from redis.asyncio import Redis

PRESENCE_TTL_SECONDS = 120
PRESENCE_STALE_SECONDS = 90

from .presence import async_redis, update_presence

class PingConsumer(AsyncJsonWebsocketConsumer):
    """Development-only connectivity check. Not a real chat endpoint."""

    async def connect(self):
        await self.accept()

    async def receive_json(self, content, **kwargs):
        if isinstance(content, dict) and content.get('type') == 'ping':
            await self.send_json({'type': 'pong'})
        else:
            await self.send_json({'type': 'error', 'message': 'Send {"type":"ping"}'})


class ProfileUpdatesConsumer(AsyncJsonWebsocketConsumer):
    """Broadcasts profile/status updates and tracks the user's online presence.

    The client sends {"type": "heartbeat"} every ~30s while the site is open.
    """

    GROUP_NAME = 'profile_updates'

    def _user(self):
        user = self.scope.get('user')
        return user if user and user.is_authenticated else None

    async def connect(self):
<<<<<<< HEAD
        self.redis = None
        await self.channel_layer.group_add(self.GROUP_NAME, self.channel_name)
        await self.accept()
        user = self._user()
        if user:
            self.redis = async_redis()
            await update_presence(self.redis, self.channel_layer, user.pk, self.channel_name, True)

    async def receive_json(self, content, **kwargs):
        user = self._user()
        if not user or not isinstance(content, dict) or content.get('type') != 'heartbeat':
            return
        # After logout the session is deleted: stop counting this tab as online.
        if not await self._session_alive():
            await self.close(code=4401)
            return
        await update_presence(self.redis, self.channel_layer, user.pk, self.channel_name, True)

    async def disconnect(self, close_code):
        user = self._user()
        if user and self.redis is not None:
            try:
                await update_presence(self.redis, self.channel_layer, user.pk, self.channel_name, False)
            finally:
                await self.redis.aclose()
                self.redis = None
        await self.channel_layer.group_discard(self.GROUP_NAME, self.channel_name)

    @database_sync_to_async
    def _session_alive(self):
        session = self.scope.get('session')
        if session is None or not session.session_key:
            return True
        return session.exists(session.session_key)
=======
        user = self.scope.get('user')
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return

        await self.channel_layer.group_add(self.GROUP_NAME, self.channel_name)
        await self.accept()
        self.redis = Redis.from_url(settings.REDIS_URL, decode_responses=True)
        await self.update_presence(user, connected=True)

    async def disconnect(self, close_code):
        try:
            if hasattr(self, 'redis'):
                await self.update_presence(self.scope['user'], connected=False)
                await self.redis.aclose()
        finally:
            await self.channel_layer.group_discard(self.GROUP_NAME, self.channel_name)

    async def receive_json(self, content, **kwargs):
        if isinstance(content, dict) and content.get('type') == 'heartbeat':
            await self.update_presence(self.scope['user'], connected=True)

    async def update_presence(self, user, connected):
        key = f'chat:presence:{user.pk}'
        now = time.time()
        if connected:
            await self.redis.zadd(key, {self.channel_name: now})
        else:
            await self.redis.zrem(key, self.channel_name)
        await self.redis.zremrangebyscore(key, '-inf', now - PRESENCE_STALE_SECONDS)
        await self.redis.expire(key, PRESENCE_TTL_SECONDS)
        is_online = await self.redis.zcard(key) > 0
        await self.set_online_status(user.pk, is_online)
        await self.channel_layer.group_send(
            self.GROUP_NAME,
            {'type': 'user_status', 'user_id': user.pk, 'is_online': is_online},
        )

    @database_sync_to_async
    def set_online_status(self, user_id, is_online):
        get_user_model().objects.filter(pk=user_id).update(
            is_online=is_online,
            last_seen=timezone.now(),
        )
>>>>>>> origin/main

    async def profile_updated(self, event):
        await self.send_json({
            'type': 'profile_updated',
            'user_id': event['user_id'],
            'avatar': event.get('avatar'),
        })

    async def friends_changed(self, event):
        await self.send_json({
            'type': 'friends.changed',
            'user_ids': event.get('user_ids', []),
        })

    async def user_status(self, event):
        await self.send_json({
            'type': 'user.status',
            'user_id': event['user_id'],
            'is_online': event['is_online'],
        })

    async def post_reaction(self, event):
        await self.send_json({
            'type': 'post.reaction',
            'post_id': event['post_id'],
            'user_id': event['user_id'],
            'reaction': event['reaction'],
            'reaction_counts': event['reaction_counts'],
        })
