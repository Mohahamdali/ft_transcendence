from django.utils.translation import gettext
import json

from channels.generic.websocket import AsyncWebsocketConsumer

from apps.users.sessions import RevocableSocketMixin


class NotificationConsumer(RevocableSocketMixin, AsyncWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return

        self.group_name = f"notifications_{user.pk}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.join_session_group()
        await self.accept()

    async def disconnect(self, close_code):
        await self.leave_session_group()
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None):
        await self.send(
            text_data=json.dumps(
                {"type": "error", "message": gettext("Notifications are server-managed.")}
            )
        )

    async def notification_event(self, event):
        await self.send(
            text_data=json.dumps(
                {"type": "notification", "notification": event["notification"]}
            )
        )

    async def notification_read_state(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "read_state",
                    "id": event["notification_id"],
                    "is_read": event["is_read"],
                }
            )
        )

    async def notification_read_all(self, event):
        await self.send(text_data=json.dumps({"type": "read_all"}))
