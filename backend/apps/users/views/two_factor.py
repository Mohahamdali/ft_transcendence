import base64
import io
import time

import pyotp
import qrcode
from django.contrib.auth import get_user_model, login
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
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
    return pyotp.TOTP(user.totp_secret).verify(code, valid_window=1)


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
    user.save(update_fields=["totp_secret"])

    uri = pyotp.TOTP(user.totp_secret).provisioning_uri(
        name=user.email,
        issuer_name="Transcendence",
    )

    image = qrcode.make(uri)
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    encoded = base64.b64encode(buffer.getvalue()).decode()

    return Response({"qr_code": f"data:image/png;base64,{encoded}"}, status=200)

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def two_factor_enable(request):
    user = request.user
    code = _read_code(request)
    if code is None:
        return Response({"error": "Invalid input"}, status=400)

    if not _code_is_valid(user, code):
        return Response({"error": "Invalid code"}, status=400)

    user.two_factor_enabled = True
    user.save(update_fields=["two_factor_enabled"])
    return Response({"message": "2FA enabled."}, status=200)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def two_factor_disable(request):
    user = request.user
    if not user.two_factor_enabled:
        return Response({"error": "2FA is not enabled"}, status=400)

    code = _read_code(request)
    if code is None:
        return Response({"error": "Invalid input"}, status=400)

    if not _code_is_valid(user, code):
        return Response({"error": "Invalid code"}, status=400)

    user.two_factor_enabled = False
    user.totp_secret = ""
    user.save(update_fields=["two_factor_enabled", "totp_secret"])
    return Response({"message": "2FA disabled."}, status=200)


@api_view(["POST"])
@permission_classes([AllowAny])
def two_factor_verify(request):
    user_id = request.session.get(PENDING_KEY)
    started_at = request.session.get(PENDING_TIME_KEY, 0)

    if user_id is None or int(time.time()) - started_at > PENDING_MAX_AGE:
        _clear_pending(request)
        return Response({"error": "Login again"}, status=401)

    tries = request.session.get(PENDING_TRIES_KEY, 0) + 1
    request.session[PENDING_TRIES_KEY] = tries
    if tries > MAX_TRIES:
        _clear_pending(request)
        return Response({"error": "Too many attempts. Login again"}, status=401)

    code = _read_code(request)
    if code is None:
        return Response({"error": "Invalid input"}, status=400)

    user = User.objects.filter(pk=user_id, is_active=True).first()
    if user is None or not _code_is_valid(user, code):
        return Response({"error": "Invalid code"}, status=400)

    _clear_pending(request)
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    return Response(
        {
            "message": "Login successful",
            "id": user.id,
            "username": user.username,
            "email": user.email,
        },
        status=200,
    )