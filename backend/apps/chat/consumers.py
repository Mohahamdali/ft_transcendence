import json
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.contrib.auth import get_user_model
from django.utils import timezone
from .models import Conversation, Message


class ChatConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4001)
            return

        self.room_name = self.scope["url_route"]["kwargs"].get("room_name", "general")
        self.room_group_name = f"chat_{self.room_name}"

        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()

        await self.set_online_status(user, True)
        history = await self.get_last_messages(self.room_name)
        await self.send(text_data=json.dumps({"type": "history", "messages": history}))

    async def disconnect(self, close_code):
        user = self.scope.get("user")
        if user and user.is_authenticated:
            await self.set_online_status(user, False)

        if hasattr(self, "room_group_name"):
            await self.channel_layer.group_discard(
                self.room_group_name, self.channel_name
            )

    async def receive(self, text_data):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4001)
            return

        try:
            data = json.loads(text_data)
        except (json.JSONDecodeError, TypeError):
            return

        content = str(data.get("message", "")).strip()
        if not content:
            return

        saved_msg = await self.save_message(self.room_name, user, content)

        await self.channel_layer.group_send(
            self.room_group_name,
            {
                "type": "chat_message",
                "message": content,
                "username": user.username,
                "created_at": saved_msg["created_at"],
            },
        )

    async def chat_message(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "message",
                    "message": event["message"],
                    "username": event["username"],
                    "created_at": event["created_at"],
                }
            )
        )

    @database_sync_to_async
    def set_online_status(self, user, is_online):
        User = get_user_model()
        User.objects.filter(id=user.id).update(
            is_online=is_online,
            last_seen=timezone.now(),
        )

    @database_sync_to_async
    def get_last_messages(self, room_name):
        conv = Conversation.objects.filter(name=room_name).first()
        if not conv:
            return []
        msgs = conv.messages.select_related("sender").order_by("-created_at")[:50]
        return [
            {
                "username": m.sender.username,
                "message": m.content,
                "created_at": m.created_at.strftime("%H:%M"),
            }
            for m in reversed(msgs)
        ]

    @database_sync_to_async
    def save_message(self, room_name, user, content):
        conv, _ = Conversation.objects.get_or_create(name=room_name)
        conv.participants.add(user)

        if room_name.startswith("dm_"):
            parts = room_name.split("_")
            if len(parts) >= 3:
                User = get_user_model()
                other_name = parts[2] if user.username == parts[1] else parts[1]
                other_user = User.objects.filter(username=other_name).first()
                if other_user:
                    conv.participants.add(other_user)

        msg = Message.objects.create(conversation=conv, sender=user, content=content)
        return {
            "id": msg.id,
            "created_at": msg.created_at.strftime("%H:%M"),
        }
