from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.utils import timezone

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
    """Broadcasts profile avatar updates to connected clients."""

    GROUP_NAME = 'profile_updates'

    async def connect(self):
        await self.channel_layer.group_add(self.GROUP_NAME, self.channel_name)
        await self.accept()
        user = self.scope.get('user')
        if user and user.is_authenticated:
            await self._set_user_online(user.pk, True)
            await self.channel_layer.group_send(
                self.GROUP_NAME,
                {'type': 'user_status', 'user_id': user.pk, 'is_online': True},
            )

    async def disconnect(self, close_code):
        user = self.scope.get('user')
        if user and user.is_authenticated:
            await self._set_user_online(user.pk, False)
            await self.channel_layer.group_send(
                self.GROUP_NAME,
                {'type': 'user_status', 'user_id': user.pk, 'is_online': False},
            )
        await self.channel_layer.group_discard(self.GROUP_NAME, self.channel_name)

    @database_sync_to_async
    def _set_user_online(self, user_id, is_online):
        from django.contrib.auth import get_user_model
        User = get_user_model()
        User.objects.filter(pk=user_id).update(
            is_online=is_online,
            last_seen=timezone.now(),
        )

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
