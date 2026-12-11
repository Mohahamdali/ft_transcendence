import re
import time

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db.models import Q

from .models import ChatBlock, Conversation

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
    other_user_id = other_user_id_from_room(room_name, user.pk)
    if other_user_id is None:
        return None
    return get_direct_conversation(user, other_user_id, create=create)
