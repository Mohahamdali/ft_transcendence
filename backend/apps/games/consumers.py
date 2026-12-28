from channels.generic.websocket import AsyncJsonWebsocketConsumer

from apps.users.sessions import RevocableSocketMixin


class GameConsumer(RevocableSocketMixin, AsyncJsonWebsocketConsumer):
    """Pushes the state of a player's games. Moves are sent over HTTP."""

    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return
        self.group = f"games_{user.pk}"
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self.join_session_group()
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, "group"):
            await self.channel_layer.group_discard(self.group, self.channel_name)
            await self.leave_session_group()

    async def receive(self, text_data=None, bytes_data=None, **kwargs):
        # Only keep-alive messages arrive here.
        return

    async def game_event(self, event):
        await self.send_json({"type": "game", "game": event["game"]})
