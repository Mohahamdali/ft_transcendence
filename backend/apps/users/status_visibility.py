from datetime import timedelta

from django.db.models import Q
from django.utils import timezone

from apps.chat.models import Message
from apps.chat.services import direct_room_name
from apps.friends.models import Friendship

ONLINE_TIMEOUT_SECONDS = 90


def can_view_online_status(viewer_id: int, target_user_id: int) -> bool:
    """Return True if viewer_id is allowed to see target_user_id's online status."""
    if not viewer_id or not target_user_id:
        return False

    if viewer_id == target_user_id:
        return True

    is_accepted_friend = Friendship.objects.filter(
        Q(sender_id=viewer_id, receiver_id=target_user_id)
        | Q(sender_id=target_user_id, receiver_id=viewer_id),
        status=Friendship.Status.ACCEPTED,
    ).exists()
    if is_accepted_friend:
        return True

    room_name = direct_room_name(viewer_id, target_user_id)
    has_exchanged_messages = Message.objects.filter(
        conversation__name=room_name,
    ).exists()
    return has_exchanged_messages


def get_user_status_data(viewer, target_user) -> dict:
    """Return online status and last_seen if viewer is authorized, else None values."""
    viewer_id = getattr(viewer, "pk", None)
    target_id = getattr(target_user, "pk", None)

    if not can_view_online_status(viewer_id, target_id):
        return {"is_online": None, "last_seen": None}

    last_seen = getattr(target_user, "last_seen", None)
    is_online = bool(
        getattr(target_user, "is_online", False)
        and last_seen
        and last_seen >= timezone.now() - timedelta(seconds=ONLINE_TIMEOUT_SECONDS)
    )
    return {
        "is_online": is_online,
        "last_seen": last_seen.isoformat() if last_seen else None,
    }

