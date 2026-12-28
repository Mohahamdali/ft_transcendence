import time

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.utils import timezone
from redis.asyncio import Redis
from apps.friends.models import Friendship
from apps.users.models import UserSettings
from apps.users.sessions import RevocableSocketMixin

PRESENCE_TTL_SECONDS = 120
PRESENCE_STALE_SECONDS = 90

class PingConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        await self.accept()

    async def receive_json(self, content, **kwargs):
        if isinstance(content, dict) and content.get('type') == 'ping':
            await self.send_json({'type': 'pong'})
        else:
            await self.send_json({'type': 'error', 'message': 'Send {"type":"ping"}'})


class ProfileUpdatesConsumer(RevocableSocketMixin, AsyncJsonWebsocketConsumer):
    GROUP_NAME = 'profile_updates'

    async def connect(self):
        user = self.scope.get('user')
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return

        await self.channel_layer.group_add(self.GROUP_NAME, self.channel_name)
        await self.join_session_group()
        await self.accept()
        self.redis = Redis.from_url(settings.REDIS_URL, decode_responses=True)
        await self.update_presence(user, connected=True)

    async def disconnect(self, close_code):
        try:
            if hasattr(self, 'redis'):
                await self.update_presence(self.scope['user'], connected=False)
                await self.redis.aclose()
        finally:
            await self.leave_session_group()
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
        is_online = await self.set_online_status(user.pk, is_online)
        await self.channel_layer.group_send(
            self.GROUP_NAME,
            {'type': 'user_status', 'user_id': user.pk, 'is_online': is_online},
        )

    @database_sync_to_async
    def set_online_status(self, user_id, is_online):
        if not UserSettings.of(user_id).show_online:
            return False
        get_user_model().objects.filter(pk=user_id).update(
            is_online=is_online,
            last_seen=timezone.now(),
        )
        return is_online

    async def profile_updated(self, event):
        await self.send_json({
            'type': 'profile_updated',
            'user_id': event['user_id'],
            'avatar': event.get('avatar'),
        })

    async def friends_changed(self, event):
        user = self.scope["user"]
        if user.pk not in event.get("user_ids", []):
            return
        await self.send_json({
            'type': 'friends.changed',
            'user_ids': event.get('user_ids', []),
        })

    async def user_status(self, event):
        user_id = event.get("user_id")
        if not await self.can_view_user_status(user_id):
            return
        await self.send_json({
            'type': 'user.status',
            'user_id': user_id,
            'is_online': event['is_online'],
        })

    @database_sync_to_async
    def can_view_user_status(self, user_id):
        user = self.scope["user"]
        if user_id == user.pk:
            return True
        return Friendship.objects.filter(
            status=Friendship.Status.ACCEPTED,
        ).filter(
            Q(sender_id=user.pk, receiver_id=user_id)
            | Q(sender_id=user_id, receiver_id=user.pk)
        ).exists()

    async def post_reaction(self, event):
        await self.send_json({
            'type': 'post.reaction',
            'post_id': event['post_id'],
            'user_id': event['user_id'],
            'reaction': event['reaction'],
            'reaction_counts': event['reaction_counts'],
        })
