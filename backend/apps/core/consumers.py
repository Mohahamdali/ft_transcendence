from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.utils import timezone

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
