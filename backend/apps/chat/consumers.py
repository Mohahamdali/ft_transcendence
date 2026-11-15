import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.contrib.auth import get_user_model
from django.utils import timezone

from .models import Conversation, Message
from .services import (
    get_conversation_for_room,
    other_user_id_from_room,
    users_cannot_chat,
)

MESSAGE_LIMIT = 2000


class ChatConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return

        self.room_name = self.scope["url_route"]["kwargs"]["room_name"]
        conversation = await self.get_conversation(user, self.room_name)
        if conversation is None:
            await self.close(code=4403)
            return

        self.conversation_id = conversation["id"]
        self.other_user_id = conversation["other_user_id"]
        self.room_group_name = f"chat_{self.room_name}"
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()

        await self.set_online_status(user, True)
        history = await self.get_last_messages(self.conversation_id)
        await self.send(
            text_data=json.dumps({"type": "history", "messages": history})
        )

    async def disconnect(self, close_code):
        if hasattr(self, "room_group_name"):
            await self.channel_layer.group_discard(
                self.room_group_name, self.channel_name
            )

        user = self.scope.get("user")
        if user and user.is_authenticated and hasattr(self, "room_group_name"):
            await self.set_online_status(user, False)

    async def receive(self, text_data=None, bytes_data=None):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return
        if text_data is None:
            await self.send_error("Text messages are required.")
            return

        try:
            data = json.loads(text_data)
        except (json.JSONDecodeError, TypeError):
            await self.send_error("Invalid message format.")
            return
        if not isinstance(data, dict):
            await self.send_error("Invalid message format.")
            return

        if data.get("type", "message") != "message":
            await self.send_error("Unsupported chat event.")
            return

        content = data.get("message")
        if not isinstance(content, str):
            await self.send_error("Message text is required.")
            return
        content = content.strip()
        if not content:
            return
        if len(content) > MESSAGE_LIMIT:
            await self.send_error(
                f"Messages must be {MESSAGE_LIMIT} characters or fewer."
            )
            return

        saved_message = await self.save_message(
            self.conversation_id, user, self.other_user_id, content
        )
        if saved_message is None:
            await self.send_error("This conversation is not available.")
            return

        await self.channel_layer.group_send(
            self.room_group_name,
            {
                "type": "chat_message",
                "id": saved_message["id"],
                "message": content,
                "username": user.username,
                "created_at": saved_message["created_at"],
                "sender_id": user.id,
            },
        )

    async def chat_message(self, event):
        user = self.scope["user"]
        if await self.is_blocked(user.id, self.other_user_id):
            return
        await self.send(
            text_data=json.dumps(
                {
                    "type": "message",
                    "id": event["id"],
                    "message": event["message"],
                    "username": event["username"],
                    "created_at": event["created_at"],
                }
            )
        )

    async def send_error(self, message):
        await self.send(text_data=json.dumps({"type": "error", "message": message}))

    @database_sync_to_async
    def get_conversation(self, user, room_name):
        conversation = get_conversation_for_room(user, room_name)
        if conversation is None:
            return None
        other_user_id = other_user_id_from_room(room_name, user.pk)
        if (
            other_user_id is None
            or not conversation.participants.filter(pk=user.pk).exists()
            or not conversation.participants.filter(pk=other_user_id).exists()
        ):
            return None
        return {"id": conversation.pk, "other_user_id": other_user_id}

    @database_sync_to_async
    def set_online_status(self, user, is_online):
        User = get_user_model()
        User.objects.filter(pk=user.pk).update(
            is_online=is_online,
            last_seen=timezone.now(),
        )

    @database_sync_to_async
    def get_last_messages(self, conversation_id):
        messages = (
            Message.objects.filter(conversation_id=conversation_id)
            .select_related("sender")
            .order_by("-created_at")[:50]
        )
        return [
            {
                "id": message.id,
                "username": message.sender.username,
                "message": message.content,
                "created_at": message.created_at.strftime("%H:%M"),
            }
            for message in reversed(list(messages))
        ]

    @database_sync_to_async
    def save_message(self, conversation_id, user, other_user_id, content):
        conversation = Conversation.objects.filter(
            pk=conversation_id, participants=user
        ).first()
        if (
            conversation is None
            or not conversation.participants.filter(pk=other_user_id).exists()
            or users_cannot_chat(user.pk, other_user_id)
        ):
            return None

        message = Message.objects.create(
            conversation=conversation,
            sender=user,
            content=content,
        )
        return {
            "id": message.pk,
            "created_at": message.created_at.strftime("%H:%M"),
        }

    @database_sync_to_async
    def is_blocked(self, first_user_id, second_user_id):
        return users_cannot_chat(first_user_id, second_user_id)
