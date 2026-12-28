import base64
import hmac
import io
import time

import pyotp
import qrcode
from django.contrib.auth import get_user_model, login
from django.db.models import Q
from django.utils.translation import gettext
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from ..throttles import TwoFactorThrottle
from .account import SensitiveThrottle, issue_recovery_codes, use_recovery_code
from .emails import notify_new_login
User = get_user_model()

PENDING_KEY = "2fa_user_id"
PENDING_TIME_KEY = "2fa_started_at"
PENDING_TRIES_KEY = "2fa_tries"
PENDING_MAX_AGE = 300
MAX_TRIES = 5


def _read_code(request):
    data = request.data
    if not isinstance(data, dict):
        return None
    code = data.get("code")
    if not isinstance(code, str):
        return None
    code = code.strip()
    if len(code) != 6 or not code.isdigit():
        return None
    return code


def _code_is_valid(user, code):
    if not user.totp_secret:
        return False
    totp = pyotp.TOTP(user.totp_secret)
    now = int(time.time()) // totp.interval
    for step in (now - 1, now, now + 1):
        if hmac.compare_digest(totp.generate_otp(step), code):
            updated = User.objects.filter(pk=user.pk).filter(
                Q(totp_last_step__isnull=True) | Q(totp_last_step__lt=step)
            ).update(totp_last_step=step)
            if updated:
                user.totp_last_step = step
            return updated == 1
    return False


def start_two_factor(request, user):
    request.session[PENDING_KEY] = user.pk
    request.session[PENDING_TIME_KEY] = int(time.time())
    request.session[PENDING_TRIES_KEY] = 0


def _clear_pending(request):
    for key in (PENDING_KEY, PENDING_TIME_KEY, PENDING_TRIES_KEY):
        request.session.pop(key, None)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def two_factor_setup(request):
    user = request.user
    if user.two_factor_enabled:
        return Response({"error": "2FA is already enabled"}, status=400)

    user.totp_secret = pyotp.random_base32()
    user.totp_last_step = None
    user.save(update_fields=["totp_secret", "totp_last_step"])

    uri = pyotp.TOTP(user.totp_secret).provisioning_uri(
        name=user.email,
        issuer_name="Transcendence",
    )

    image = qrcode.make(uri)
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    encoded = base64.b64encode(buffer.getvalue()).decode()

    return Response(
        {"qr_code": f"data:image/png;base64,{encoded}", "secret": user.totp_secret},
        status=200,
    )

@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([SensitiveThrottle])
def two_factor_enable(request):
    user = request.user
    code = _read_code(request)
    if code is None:
        return Response({"error": gettext("Invalid input")}, status=400)

    if not _code_is_valid(user, code):
        return Response({"error": gettext("Invalid code")}, status=400)

    user.two_factor_enabled = True
    user.save(update_fields=["two_factor_enabled"])
    return Response({"message": "2FA enabled.", "recovery_codes": issue_recovery_codes(user)}, status=200)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([SensitiveThrottle])
def two_factor_disable(request):
    user = request.user
    if not user.two_factor_enabled:
        return Response({"error": "2FA is not enabled"}, status=400)

    code = _read_code(request)
    if code is None:
        return Response({"error": gettext("Invalid input")}, status=400)

    if not _code_is_valid(user, code):
        return Response({"error": gettext("Invalid code")}, status=400)

    user.two_factor_enabled = False
    user.totp_secret = ""
    user.totp_last_step = None
    user.save(update_fields=["two_factor_enabled", "totp_secret", "totp_last_step"])
    user.recovery_codes.all().delete()
    return Response({"message": "2FA disabled."}, status=200)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@throttle_classes([SensitiveThrottle])
def recovery_codes(request):
    user = request.user
    code = _read_code(request)
    if not user.two_factor_enabled or code is None or not _code_is_valid(user, code):
        return Response({"error": gettext("Invalid code")}, status=400)
    return Response({"recovery_codes": issue_recovery_codes(user)})


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([TwoFactorThrottle])
def two_factor_verify(request):
    user_id = request.session.get(PENDING_KEY)
    started_at = request.session.get(PENDING_TIME_KEY, 0)

    if user_id is None or int(time.time()) - started_at > PENDING_MAX_AGE:
        _clear_pending(request)
        return Response({"error": gettext("Login again")}, status=401)

    tries = request.session.get(PENDING_TRIES_KEY, 0) + 1
    request.session[PENDING_TRIES_KEY] = tries
    if tries > MAX_TRIES:
        _clear_pending(request)
        return Response({"error": gettext("Too many attempts. Login again")}, status=401)

    recovery_code = request.data.get("recovery_code") if isinstance(request.data, dict) else None
    code = _read_code(request)
    if code is None and not (isinstance(recovery_code, str) and recovery_code.strip()):
        return Response({"error": gettext("Invalid input")}, status=400)

    user = User.objects.filter(pk=user_id, is_active=True).first()
    accepted = user is not None and (
        _code_is_valid(user, code) if code is not None else use_recovery_code(user, recovery_code)
    )
    if not accepted:
        if tries >= MAX_TRIES:
            _clear_pending(request)
            return Response({"error": gettext("Too many attempts. Login again")}, status=401)
        return Response({"error": gettext("Invalid code")}, status=400)

    _clear_pending(request)
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    notify_new_login(user, request)
    return Response(
        {
            "message": gettext("Login successful"),
            "id": user.id,
            "username": user.username,
            "email": user.email,
        },
        status=200,
    )