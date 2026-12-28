import uuid
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db.models import Q
from django.utils import timezone

from apps.chat.services import users_cannot_chat
from apps.friends.services import audience_allows
from apps.notifications.models import Notification
from apps.notifications.services import create_notification
from apps.users.models import UserSettings

from .models import Call

RING_SECONDS = 60
ALIVE_SECONDS = 90
MAX_CALLS_PER_MINUTE = 10


def _alive_key(call_id):
    return f"call:{call_id}"


def _line_key(call_id, side):
    return f"call:{call_id}:{side}"


def touch(call_id):
    """Marks a call as still running; without it a crashed call would keep people busy."""
    cache.set(_alive_key(call_id), 1, ALIVE_SECONDS)


def set_line(call_id, side, channel_name):
    cache.set(_line_key(call_id, side), channel_name, 24 * 3600)


def peer_line(call, user_id):
    return cache.get(_line_key(call.pk, "callee" if user_id == call.caller_id else "caller"))


def is_busy(user_id):
    calls = Call.objects.filter(Q(caller_id=user_id) | Q(callee_id=user_id)).filter(
        Q(status=Call.Status.ACTIVE)
        | Q(status=Call.Status.RINGING, created_at__gt=timezone.now() - timedelta(seconds=RING_SECONDS))
    )
    return any(cache.get(_alive_key(pk)) for pk in calls.values_list("pk", flat=True))


def start_call(caller, callee_id, video):
    """Returns (call, None) or (None, reason)."""
    rate_key = f"call-rate:{caller.pk}"
    cache.add(rate_key, 0, 60)
    if cache.incr(rate_key) > MAX_CALLS_PER_MINUTE:
        return None, "unavailable"
    callee = get_user_model().objects.filter(pk=callee_id, is_active=True).first()
    if callee is None or callee.pk == caller.pk or users_cannot_chat(caller.pk, callee.pk):
        return None, "unavailable"
    if not audience_allows(UserSettings.of(callee.pk).call_privacy, callee.pk, caller.pk):
        return None, "not_allowed"
    if is_busy(caller.pk) or is_busy(callee.pk):
        return None, "busy"
    call = Call.objects.create(caller=caller, callee=callee, video=video)
    touch(call.pk)
    return call, None


def find_call(call_id, user_id):
    try:
        call_id = uuid.UUID(str(call_id))
    except ValueError:
        return None
    return Call.objects.filter(Q(caller_id=user_id) | Q(callee_id=user_id), pk=call_id).first()


def answer_call(call_id, user_id):
    """Only one of the callee's open tabs can win this update."""
    call = find_call(call_id, user_id)
    if call is None or call.callee_id != user_id or not cache.get(_alive_key(call.pk)):
        return None
    won = Call.objects.filter(pk=call.pk, status=Call.Status.RINGING).update(
        status=Call.Status.ACTIVE, answered_at=timezone.now()
    )
    touch(call.pk)
    return call if won else None


def finish_call(call_id, user_id):
    """Returns (call, final status), or (None, None) when it was already over."""
    call = find_call(call_id, user_id)
    if call is None:
        return None, None
    ringing_result = Call.Status.MISSED if user_id == call.caller_id else Call.Status.DECLINED
    now = timezone.now()
    for before, after in ((Call.Status.RINGING, ringing_result), (Call.Status.ACTIVE, Call.Status.ENDED)):
        if Call.objects.filter(pk=call.pk, status=before).update(status=after, ended_at=now):
            cache.delete(_alive_key(call.pk))
            if after == Call.Status.MISSED:
                create_notification(
                    recipient=call.callee,
                    actor=call.caller,
                    event_type=Notification.EventType.CALL_MISSED,
                    message=f"You missed a call from {call.caller.username}.",
                    target_url=f"/chat?user={call.caller_id}",
                )
            return call, str(after)
    return None, None
