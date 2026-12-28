import hashlib
import ipaddress
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.sessions.models import Session
from django.core.cache import cache
from django.utils import timezone

from .models import UserSession

logger = logging.getLogger(__name__)
TOUCH_SECONDS = 300


def session_group(session_key):
    return f"session_{hashlib.sha256(session_key.encode()).hexdigest()[:40]}"


def client_ip(request):
    try:
        return str(ipaddress.ip_address(request.META.get("HTTP_X_REAL_IP") or request.META.get("REMOTE_ADDR") or ""))
    except ValueError:
        return None


def record_session(user, request):
    if not request.session.session_key:
        request.session.save()
    UserSession.objects.update_or_create(
        session_key=request.session.session_key,
        defaults={
            "user": user,
            "user_agent": request.META.get("HTTP_USER_AGENT", "")[:300],
            "ip_address": client_ip(request),
            "last_used": timezone.now(),
        },
    )


def close_sockets(session_key):
    """Live WebSockets outlive the HTTP session, so they are closed explicitly."""
    layer = get_channel_layer()
    if layer is None:
        return
    try:
        async_to_sync(layer.group_send)(session_group(session_key), {"type": "session_revoked"})
    except Exception:
        logger.exception("Could not close the sockets of a revoked session.")


def revoke_sessions(sessions):
    keys = list(sessions.values_list("session_key", flat=True))
    Session.objects.filter(session_key__in=keys).delete()
    UserSession.objects.filter(session_key__in=keys).delete()
    for key in keys:
        close_sockets(key)
    return len(keys)


class SessionActivityMiddleware:
    """Keeps the "last used" date fresh, writing at most once per session every few minutes."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        key = request.session.session_key
        if key and request.user.is_authenticated and cache.add(f"seen:{session_group(key)}", 1, TOUCH_SECONDS):
            record_session(request.user, request)
        return self.get_response(request)


class RevocableSocketMixin:
    """Closes the socket when the login session behind it is revoked."""

    async def join_session_group(self):
        key = getattr(self.scope.get("session"), "session_key", None)
        if key:
            self.session_group_name = session_group(key)
            await self.channel_layer.group_add(self.session_group_name, self.channel_name)

    async def leave_session_group(self):
        if hasattr(self, "session_group_name"):
            await self.channel_layer.group_discard(self.session_group_name, self.channel_name)

    async def session_revoked(self, event):
        await self.close(code=4401)
