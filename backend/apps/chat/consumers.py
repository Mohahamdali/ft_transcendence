import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.conf import settings
from django.utils import timezone, translation
from django.utils.translation import gettext_lazy

from apps.users.sessions import RevocableSocketMixin

from .models import Conversation, GroupRead, Message
from .services import (
    create_message,
    get_conversation_for_room,
    message_payload,
    message_queryset,
    other_user_id_from_room,
    react,
    set_in_room,
    unsend,
    users_cannot_chat,
)

MESSAGE_LIMIT = 2000


class ChatConsumer(RevocableSocketMixin, AsyncWebsocketConsumer):
    is_group = False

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
        self.is_group = conversation["is_group"]
        self.room_group_name = f"chat_{self.room_name}"
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.join_session_group()
        await self.accept()
        await self.mark_in_room(user, True)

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
        await self.send_event({"type": "history", "messages": history})

    async def disconnect(self, close_code):
        await self.leave_session_group()
        user = self.scope.get("user")
        if hasattr(self, "conversation_id") and user and user.is_authenticated:
            await self.mark_in_room(user, False)
        if hasattr(self, "room_group_name"):
            await self.channel_layer.group_discard(
                self.room_group_name, self.channel_name
            )

    async def receive(self, text_data=None, bytes_data=None):
        user = self.scope.get("user")
        if not user or not user.is_authenticated:
            await self.close(code=4401)
            return
        if text_data is None:
            await self.send_error(gettext_lazy("Text messages are required."))
            return

        try:
            data = json.loads(text_data)
        except (json.JSONDecodeError, TypeError):
            await self.send_error(gettext_lazy("Invalid message format."))
            return
        if not isinstance(data, dict):
            await self.send_error(gettext_lazy("Invalid message format."))
            return

        event_type = data.get("type", "message")
        if event_type == "heartbeat":
            await self.mark_in_room(user, True)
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
        if event_type in ("react", "unsend"):
            if not await self.can_send(user):
                return
            change = await self.change_message(user, event_type, data)
            if change is None:
                await self.send_error(gettext_lazy("This message can no longer be changed."))
                return
            await self.channel_layer.group_send(
                self.room_group_name, {"type": "message_changed", "change": change}
            )
            return
        if event_type != "message":
            await self.send_error(gettext_lazy("Unsupported chat event."))
            return

        content = data.get("message")
        if not isinstance(content, str):
            await self.send_error(gettext_lazy("Message text is required."))
            return
        content = content.strip()
        if not content:
            return
        if len(content) > MESSAGE_LIMIT:
            await self.send_error(
                gettext_lazy("Messages must be %(limit)d characters or fewer."),
                limit=MESSAGE_LIMIT,
            )
            return

        saved_message = await self.save_message(
            self.conversation_id, user, self.other_user_id, content, data.get("reply_to")
        )
        if saved_message is None:
            await self.send_error(gettext_lazy("This conversation is not available."))
            return

        await self.channel_layer.group_send(
            self.room_group_name,
            {
                "type": "chat_message",
                **saved_message,
                "sender_id": user.id,
            },
        )

    async def chat_message(self, event):
        user = self.scope["user"]
        if await self.is_hidden_from(user):
            return

        await self.send_event(
            {
                **{key: value for key, value in event.items() if key != "sender_id"},
                "type": "message",
            }
        )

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

    async def message_changed(self, event):
        if not await self.is_hidden_from(self.scope["user"]):
            await self.send_event(event["change"])

    async def read_receipt(self, event):
        await self.send_event(
            {
                "type": "read_receipt",
                "message_ids": event["message_ids"],
                "username": event["username"],
            }
        )

    async def typing_indicator(self, event):
        if await self.is_hidden_from(self.scope["user"]):
            return
        await self.send_event(
            {
                "type": "typing",
                "user_id": event["user_id"],
                "username": event["username"],
                "is_typing": event["is_typing"],
            }
        )

    async def send_error(self, message, **values):
        language = self.scope.get("cookies", {}).get(settings.LANGUAGE_COOKIE_NAME, "")
        try:
            language = translation.get_supported_language_variant(language)
        except LookupError:
            language = settings.LANGUAGE_CODE
        with translation.override(language):
            text = str(message) % values if values else str(message)
        await self.send_event({"type": "error", "message": text})

    async def send_event(self, event):
        await self.send(text_data=json.dumps(event))

    @database_sync_to_async
    def get_conversation(self, user, room_name):
        conversation = get_conversation_for_room(user, room_name, create=False)
        if conversation is None:
            return None
        other_user_id = other_user_id_from_room(room_name, user.pk)
        if other_user_id is None and not conversation.is_group:
            return None
        return {"id": conversation.pk, "other_user_id": other_user_id, "is_group": conversation.is_group}

    @database_sync_to_async
    def get_last_messages(self, conversation_id):
        messages = (
            message_queryset()
            .filter(conversation_id=conversation_id)
            .order_by("-created_at")[:50]
        )
        return [
            {
                **message_payload(message),
                "read_at": message.read_at.isoformat() if message.read_at else None,
            }
            for message in reversed(list(messages))
        ]

    @database_sync_to_async
    def change_message(self, user, action, data):
        message_id = data.get("id")
        if action == "unsend":
            if not unsend(self.conversation_id, user, message_id):
                return None
            return {"type": "unsent", "id": message_id}
        reactions = react(self.conversation_id, user, message_id, data.get("emoji"))
        return None if reactions is None else {"type": "reactions", "id": message_id, "reactions": reactions}

    @database_sync_to_async
    def save_message(self, conversation_id, user, other_user_id, content, reply_to_id=None):
        message = create_message(conversation_id, user, other_user_id, content=content, reply_to_id=reply_to_id)
        return message_payload(message) if message else None

    @database_sync_to_async
    def mark_in_room(self, user, present):
        set_in_room(self.conversation_id, user.pk, self.channel_name, present)

    @database_sync_to_async
    def mark_unread_messages_read(self, conversation_id, user):
        if self.is_group:
            latest = Message.objects.filter(conversation_id=conversation_id).order_by("-pk").first()
            self.save_group_read(conversation_id, user, latest.pk if latest else 0)
            return []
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
        if self.is_group:
            self.save_group_read(conversation_id, user, message_id)
            return False
        updated = Message.objects.filter(
            pk=message_id,
            conversation_id=conversation_id,
            read_at__isnull=True,
        ).exclude(sender=user).update(read_at=timezone.now())
        return updated > 0

    @staticmethod
    def save_group_read(conversation_id, user, message_id):
        GroupRead.objects.update_or_create(
            conversation_id=conversation_id, user=user, defaults={"last_message_id": message_id}
        )

    async def is_hidden_from(self, user):
        """True when this event must not reach the user any more (blocked, or removed from the group)."""
        if not self.is_group:
            return await self.is_blocked(user.id, self.other_user_id)
        if await self.can_send(user):
            return False
        await self.close(code=4403)
        return True

    @database_sync_to_async
    def can_send(self, user):
        if self.is_group:
            return Conversation.objects.filter(pk=self.conversation_id, participants=user).exists()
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
