import logging
import re
import time

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.core.images import delete_files
from apps.friends.services import audience_allows
from apps.notifications.models import Notification
from apps.notifications.services import create_notification

from apps.users.models import UserSettings

from .models import ChatBlock, Conversation, Message, MessageReaction

logger = logging.getLogger(__name__)

ROOM_NAME_PATTERN = re.compile(r"dm_(\d{1,19})_(\d{1,19})")
MAX_USER_ID = (1 << 63) - 1
ROOM_PRESENCE_SECONDS = 60


def room_presence_key(conversation_id, user_id):
    return f"chat:room:{conversation_id}:{user_id}"


def set_in_room(conversation_id, user_id, channel_name, present):
    key = room_presence_key(conversation_id, user_id)
    now = time.time()
    channels = {
        name: seen
        for name, seen in (cache.get(key) or {}).items()
        if seen > now - ROOM_PRESENCE_SECONDS
    }
    if present:
        channels[channel_name] = now
    else:
        channels.pop(channel_name, None)
    if channels:
        cache.set(key, channels, ROOM_PRESENCE_SECONDS)
    else:
        cache.delete(key)


def is_in_room(conversation_id, user_id):
    now = time.time()
    return any(
        seen > now - ROOM_PRESENCE_SECONDS
        for seen in (cache.get(room_presence_key(conversation_id, user_id)) or {}).values()
    )


def direct_room_name(first_user_id, second_user_id):
    first_id, second_id = sorted((int(first_user_id), int(second_user_id)))
    return f"dm_{first_id}_{second_id}"


def other_user_id_from_room(room_name, user_id):
    match = ROOM_NAME_PATTERN.fullmatch(room_name)
    if not match:
        return None

    first_id, second_id = (int(value) for value in match.groups())
    if (
        first_id > MAX_USER_ID
        or second_id > MAX_USER_ID
        or first_id == second_id
        or room_name != direct_room_name(first_id, second_id)
    ):
        return None
    if first_id == user_id:
        return second_id
    if second_id == user_id:
        return first_id
    return None


def users_cannot_chat(first_user_id, second_user_id):
    return ChatBlock.objects.filter(
        Q(blocker_id=first_user_id, blocked_id=second_user_id)
        | Q(blocker_id=second_user_id, blocked_id=first_user_id)
    ).exists()


def chat_block_status(user):
    pairs = list(
        ChatBlock.objects.filter(Q(blocker=user) | Q(blocked=user)).values_list(
            "blocker_id", "blocked_id"
        )
    )
    blocked_by_me = {blocked for blocker, blocked in pairs if blocker == user.pk}
    blocked_me = {blocker for blocker, _ in pairs if blocker != user.pk}
    return blocked_by_me, blocked_me, blocked_by_me | blocked_me


def get_direct_conversation(user, other_user_id, create=True):
    if not user.is_authenticated or user.pk == other_user_id:
        return None

    User = get_user_model()
    other_user = User.objects.filter(pk=other_user_id).first()
    if other_user is None:
        return None

    name = direct_room_name(user.pk, other_user.pk)
    conversation = Conversation.objects.filter(name=name).first()
    if users_cannot_chat(user.pk, other_user.pk):
        return None
    if conversation is None:
        if not create:
            return None
        conversation, _ = Conversation.objects.get_or_create(name=name)

    if create:
        conversation.participants.add(user, other_user)
    elif not (
        conversation.participants.filter(pk=user.pk).exists()
        and conversation.participants.filter(pk=other_user.pk).exists()
    ):
        return None
    return conversation


def get_conversation_for_room(user, room_name, create=True):
    if room_name.startswith("grp_"):
        return Conversation.objects.filter(name=room_name, is_group=True, participants=user).first()
    other_user_id = other_user_id_from_room(room_name, user.pk)
    if other_user_id is None:
        return None
    return get_direct_conversation(user, other_user_id, create=create)


REACTIONS = ("👍", "❤️", "😂", "😮", "😢", "🔥")


def message_queryset():
    """Messages with everything message_payload() reads."""
    return Message.objects.select_related(
        "sender__profile", "reply_to__sender", "game__player1__profile", "game__player2__profile"
    ).prefetch_related("reactions__user")


def reactions_payload(message):
    return [{"emoji": item.emoji, "username": item.user.username} for item in message.reactions.all()]


def reply_payload(message):
    if message is None:
        return None
    return {
        "id": message.pk,
        "username": message.sender.username,
        "kind": message.kind,
        "content": message.content[:120] or message.attachment_name,
    }


def message_payload(message):
    profile = getattr(message.sender, "profile", None)
    return {
        "id": message.pk,
        "message": message.content,
        "username": message.sender.username,
        "avatar": profile.avatar.url if profile and profile.avatar else None,
        "created_at": message.created_at.strftime("%H:%M"),
        "audio_url": message.audio.url if message.audio else None,
        "audio_duration": message.audio_duration,
        "sent_at": message.created_at.isoformat(),
        "deleted": message.deleted_at is not None,
        "attachment": (
            {
                "url": message.attachment.url,
                "name": message.attachment_name,
                "size": message.attachment_size,
                "kind": message.attachment_kind,
            }
            if message.attachment
            else None
        ),
        "reply_to": reply_payload(message.reply_to),
        "reactions": reactions_payload(message),
        "game": message.game.payload() if message.game else None,
    }


def react(conversation_id, user, message_id, emoji):
    """Set, change or (with the same emoji again) remove a reaction. Returns the new list or None."""
    if type(message_id) is not int or emoji not in REACTIONS:
        return None
    message = Message.objects.filter(
        pk=message_id, conversation_id=conversation_id, deleted_at__isnull=True
    ).first()
    if message is None:
        return None
    if not MessageReaction.objects.filter(message=message, user=user, emoji=emoji).delete()[0]:
        MessageReaction.objects.update_or_create(message=message, user=user, defaults={"emoji": emoji})
    return reactions_payload(message)


def unsend(conversation_id, user, message_id):
    """Empty one of the user's own messages; a placeholder stays in the conversation."""
    if type(message_id) is not int:
        return False
    with transaction.atomic():
        message = (
            Message.objects.select_for_update()
            .filter(
                pk=message_id, conversation_id=conversation_id, sender=user, deleted_at__isnull=True, game__isnull=True
            )
            .first()
        )
        if message is None:
            return False
        files = message_files([message])
        message.content = message.audio = message.attachment = ""
        message.attachment_name = message.attachment_kind = ""
        message.audio_duration = message.attachment_size = message.reply_to = None
        message.deleted_at = timezone.now()
        message.save()
        message.reactions.all().delete()
        transaction.on_commit(lambda: delete_files(files))
    return True


def message_files(messages):
    """(storage, name) of every file stored with these messages."""
    return [(f.storage, f.name) for message in messages for f in (message.audio, message.attachment) if f]


def privacy_allows_message(conversation, sender_id, receiver_id):
    """Answering is always possible: writing to someone opens the conversation both ways."""
    if audience_allows(UserSettings.of(receiver_id).message_privacy, receiver_id, sender_id):
        return True
    return conversation.messages.filter(sender_id=receiver_id).exists()


def create_message(
    conversation_id, sender, other_user_id=None, *, ignore_privacy=False, notification=None, reply_to_id=None, **fields
):
    """Save a message and notify the receivers. Returns None when sending is not allowed."""
    conversation = Conversation.objects.filter(pk=conversation_id, participants=sender).first()
    if conversation is None:
        return None
    receivers = conversation.participants.exclude(pk=sender.pk)
    if not conversation.is_group:
        receivers = receivers.filter(pk=other_user_id)
        if not receivers or users_cannot_chat(sender.pk, other_user_id):
            return None
        if not ignore_privacy and not privacy_allows_message(conversation, sender.pk, other_user_id):
            return None

    if type(reply_to_id) is int:
        fields["reply_to"] = conversation.messages.filter(pk=reply_to_id, deleted_at__isnull=True).first()
    message = Message.objects.create(conversation=conversation, sender=sender, **fields)
    target_url = f"/chat?room={conversation.name}" if conversation.is_group else f"/chat?user={sender.pk}"
    already_told = set()
    if conversation.is_group:
        # One unread notification per busy group is enough.
        already_told = set(
            Notification.objects.filter(
                recipient__in=receivers,
                event_type=Notification.EventType.MESSAGE_RECEIVED,
                target_url=target_url,
                is_read=False,
            ).values_list("recipient_id", flat=True)
        )
    for receiver in receivers:
        if receiver.pk in already_told or is_in_room(conversation_id, receiver.pk):
            continue
        create_notification(
            recipient=receiver,
            actor=sender,
            **(
                notification
                or {
                    "event_type": Notification.EventType.MESSAGE_RECEIVED,
                    "message": f"{sender.username} sent you a message.",
                    "target_url": target_url,
                }
            ),
        )
    return message


def broadcast_message(room_name, message):
    payload = message_payload(message)
    try:
        async_to_sync(get_channel_layer().group_send)(
            f"chat_{room_name}",
            {"type": "chat_message", **payload, "sender_id": message.sender_id},
        )
    except Exception:
        logger.exception("Could not broadcast message %s", message.pk)
    return payload


VOICE_MAX_BYTES = 4 * 1024 * 1024
VOICE_MAX_SECONDS = 300


def voice_extension(uploaded_file):
    """Detect the audio container from its first bytes; the client's file name is not trusted."""
    uploaded_file.seek(0)
    header = uploaded_file.read(12)
    uploaded_file.seek(0)
    if header.startswith(b"\x1a\x45\xdf\xa3"):
        return ".webm"
    if header.startswith(b"OggS"):
        return ".ogg"
    if header[4:8] == b"ftyp":
        return ".m4a"
    return None
