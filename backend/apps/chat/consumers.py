import json
import time

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import timezone
from redis.asyncio import Redis

from .models import Conversation, Message
from .services import (
    get_conversation_for_room,
    other_user_id_from_room,
    users_cannot_chat,
)

MESSAGE_LIMIT = 2000
PRESENCE_TTL_SECONDS = 120
PRESENCE_STALE_SECONDS = 90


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

        self.redis = Redis.from_url(settings.REDIS_URL, decode_responses=True)
        await self.update_presence(user, connected=True)

        read_ids = await self.mark_unread_messages_read(self.conversation_id, user)
        if read_ids:
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "read_receipt",
                    "message_ids": read_ids,
                    "username": user.username,
                },
            )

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
        if user and user.is_authenticated and hasattr(self, "redis"):
            try:
                await self.update_presence(user, connected=False)
            finally:
                await self.redis.aclose()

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

        event_type = data.get("type", "message")
        if event_type == "heartbeat":
            await self.update_presence(user, connected=True)
            return
        if event_type == "typing":
            if not await self.can_send(user):
                return
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "typing_indicator",
                    "user_id": user.id,
                    "username": user.username,
                    "is_typing": data.get("is_typing") is True,
                },
            )
            return
        if event_type != "message":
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
        if event["sender_id"] != user.id:
            read_at = await self.mark_message_read(
                self.conversation_id, user, event["id"]
            )
            if read_at:
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        "type": "read_receipt",
                        "message_ids": [event["id"]],
                        "username": user.username,
                    },
                )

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

    async def read_receipt(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": "read_receipt",
                    "message_ids": event["message_ids"],
                    "username": event["username"],
                }
            )
        )

    async def typing_indicator(self, event):
        if await self.is_blocked(self.scope["user"].id, self.other_user_id):
            return
        await self.send(
            text_data=json.dumps(
                {
                    "type": "typing",
                    "user_id": event["user_id"],
                    "username": event["username"],
                    "is_typing": event["is_typing"],
                }
            )
        )

    async def send_error(self, message):
        await self.send(
            text_data=json.dumps({"type": "error", "message": message})
        )

    async def update_presence(self, user, connected):
        key = f"chat:presence:{user.id}"
        now = time.time()
        if connected:
            await self.redis.zadd(key, {self.channel_name: now})
        else:
            await self.redis.zrem(key, self.channel_name)
        await self.redis.zremrangebyscore(
            key, "-inf", now - PRESENCE_STALE_SECONDS
        )
        await self.redis.expire(key, PRESENCE_TTL_SECONDS)
        is_online = await self.redis.zcard(key) > 0
        await self.set_online_status(user, is_online)
        channel_layer = getattr(self, "channel_layer", None)
        if channel_layer is not None:
            await channel_layer.group_send(
                "profile_updates",
                {
                    "type": "user_status",
                    "user_id": user.pk,
                    "is_online": is_online,
                },
            )

    @database_sync_to_async
    def get_conversation(self, user, room_name):
        conversation = get_conversation_for_room(user, room_name, create=False)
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
                "read_at": message.read_at.isoformat() if message.read_at else None,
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
        ):
            return None
        if users_cannot_chat(user.pk, other_user_id):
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
    def mark_unread_messages_read(self, conversation_id, user):
        unread = Message.objects.filter(
            conversation_id=conversation_id,
            read_at__isnull=True,
        ).exclude(sender=user)
        message_ids = list(unread.values_list("pk", flat=True))
        if message_ids:
            unread.update(read_at=timezone.now())
        return message_ids

    @database_sync_to_async
    def mark_message_read(self, conversation_id, user, message_id):
        updated = Message.objects.filter(
            pk=message_id,
            conversation_id=conversation_id,
            read_at__isnull=True,
        ).exclude(sender=user).update(read_at=timezone.now())
        return updated > 0

    @database_sync_to_async
    def can_send(self, user):
        conversation = Conversation.objects.filter(
            pk=self.conversation_id,
            participants=user,
        ).filter(participants__pk=self.other_user_id).exists()
        return bool(
            conversation and not users_cannot_chat(user.pk, self.other_user_id)
        )

    @database_sync_to_async
    def is_blocked(self, first_user_id, second_user_id):
        return users_cannot_chat(first_user_id, second_user_id)
