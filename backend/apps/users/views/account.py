import secrets

from django.contrib.auth import update_session_auth_hash
from django.contrib.sessions.models import Session
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.crypto import salted_hmac
from django.utils.translation import gettext
from rest_framework import serializers, status
from rest_framework.decorators import api_view, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from ..models import RecoveryCode, User, UserSession, UserSettings
from ..sessions import close_sockets, record_session, revoke_sessions
from ..validators import validate_user_password
from .emails import describe_device

RECOVERY_CODE_COUNT = 10
RECOVERY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"


class SensitiveThrottle(UserRateThrottle):
    scope = "sensitive"
    rate = "10/min"


def _hash_code(user, code):
    normalized = "".join(ch for ch in code.lower() if ch.isalnum())
    return salted_hmac("recovery-code", f"{user.pk}:{normalized}", algorithm="sha256").hexdigest()


@transaction.atomic
def issue_recovery_codes(user):
    user.recovery_codes.all().delete()
    raw = ["".join(secrets.choice(RECOVERY_ALPHABET) for _ in range(10)) for _ in range(RECOVERY_CODE_COUNT)]
    RecoveryCode.objects.bulk_create(RecoveryCode(user=user, code_hash=_hash_code(user, code)) for code in raw)
    return [f"{code[:5]}-{code[5:]}" for code in raw]


def use_recovery_code(user, code):
    """Each code works once; the conditional update keeps that true under concurrency."""
    return user.recovery_codes.filter(code_hash=_hash_code(user, code), used_at__isnull=True).update(
        used_at=timezone.now()
    ) > 0


class UserSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserSettings
        exclude = ["id", "user"]


@api_view(["GET", "PATCH"])
def user_settings(request):
    user = request.user
    if request.method == "PATCH":
        instance, _ = UserSettings.objects.get_or_create(user=user)
        serializer = UserSettingsSerializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        if not instance.show_online:
            User.objects.filter(pk=user.pk).update(is_online=False, last_seen=None)
    else:
        instance = UserSettings.of(user.pk)
    return Response(
        {
            **UserSettingsSerializer(instance).data,
            "account": {
                "email": user.email,
                "username": user.username,
                "has_password": user.has_usable_password(),
                "two_factor_enabled": user.two_factor_enabled,
                "recovery_codes_left": user.recovery_codes.filter(used_at__isnull=True).count(),
                "date_joined": user.date_joined.isoformat(),
            },
        }
    )


@api_view(["POST"])
@throttle_classes([SensitiveThrottle])
def change_password(request):
    user = request.user
    data = request.data if isinstance(request.data, dict) else {}
    current, new = data.get("current_password"), data.get("new_password")
    if user.has_usable_password() and not (isinstance(current, str) and user.check_password(current)):
        return Response({"error": gettext("Wrong password"), "field": "current"}, status=status.HTTP_400_BAD_REQUEST)
    if not user.has_usable_password():
        return Response(
            {"error": gettext("Use the password reset link to create a password for this account.")},
            status=status.HTTP_400_BAD_REQUEST,
        )
    try:
        validate_user_password(new, user.username, user.email)
    except ValueError as error:
        return Response({"error": str(error), "field": "new"}, status=status.HTTP_400_BAD_REQUEST)
    if new == current:
        return Response(
            {"error": gettext("Choose a password you are not using now."), "field": "new"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    user.set_password(new)
    user.save(update_fields=["password"])
    old_key = request.session.session_key
    update_session_auth_hash(request, user)
    UserSession.objects.filter(session_key=old_key).delete()
    if old_key:
        close_sockets(old_key)
    record_session(user, request)
    revoke_sessions(user.login_sessions.exclude(session_key=request.session.session_key))
    return Response({"message": gettext("Password changed. Your other devices were signed out.")})


@api_view(["GET", "DELETE"])
def sessions(request):
    current_key = request.session.session_key
    if request.method == "DELETE":
        return Response({"closed": revoke_sessions(request.user.login_sessions.exclude(session_key=current_key))})

    rows = list(request.user.login_sessions.all())
    alive = set(
        Session.objects.filter(
            session_key__in=[row.session_key for row in rows], expire_date__gt=timezone.now()
        ).values_list("session_key", flat=True)
    )
    return Response(
        [
            {
                "id": row.pk,
                "device": describe_device(row.user_agent),
                "ip_address": row.ip_address,
                "created_at": row.created_at.isoformat(),
                "last_used": row.last_used.isoformat(),
                "is_current": row.session_key == current_key,
            }
            for row in rows
            if row.session_key in alive
        ]
    )


@api_view(["DELETE"])
def session_detail(request, session_id):
    session = get_object_or_404(UserSession, pk=session_id, user=request.user)
    if session.session_key == request.session.session_key:
        return Response({"error": gettext("Use log out to close this session.")}, status=status.HTTP_400_BAD_REQUEST)
    revoke_sessions(UserSession.objects.filter(pk=session.pk))
    return Response(status=status.HTTP_204_NO_CONTENT)
