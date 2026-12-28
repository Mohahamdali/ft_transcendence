import hashlib

from django.contrib.auth import authenticate, get_user_model, login
from django.core.cache import cache
from django.utils.translation import gettext
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from .two_factor import start_two_factor
from ..sessions import client_ip
from ..throttles import LoginThrottle
from .emails import notify_new_login
User = get_user_model()

MAX_FAILED_LOGINS = 10
FAILED_LOGIN_SECONDS = 15 * 60


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([LoginThrottle])
def login_view(request):
    data = request.data
    if not isinstance(data, dict):
        return Response({"error": gettext("Expected a JSON object")}, status=400)

    email = data.get("email")
    password = data.get("password")

    if (
        not isinstance(email, str) or not email.strip()
        or not isinstance(password, str) or not password
    ):
        return Response({"error": gettext("Invalid input")}, status=400)

    email = email.strip().lower()
    found = User.objects.filter(email__iexact=email).first()
    # Limits guessing on one account from many addresses. Devices the owner already
    # uses stay allowed, so nobody can lock them out on purpose.
    failures_key = f"login-failures:{hashlib.sha256(email.encode()).hexdigest()}"
    if cache.get(failures_key, 0) >= MAX_FAILED_LOGINS and not (
        found and found.login_sessions.filter(ip_address=client_ip(request)).exists()
    ):
        return Response(
            {"error": gettext("Too many attempts. Try again later.")},
            status=429,
            headers={"Retry-After": str(FAILED_LOGIN_SECONDS)},
        )
    login_name = found.username if found else email

    user = authenticate(request, username=login_name, password=password)
    if user is None:
        cache.add(failures_key, 0, FAILED_LOGIN_SECONDS)
        cache.incr(failures_key)
        return Response({"error": gettext("Invalid credentials")}, status=401)
    cache.delete(failures_key)
    if not user.email_verified:
        return Response(
            {
                "error": gettext("Please confirm your email before logging in. Check your inbox for the link."),
                "email_not_verified": True,
            },
            status=403,
        )
    if user.two_factor_enabled:
        start_two_factor(request, user)
        return Response({"two_factor_required": True}, status=200)
    login(request, user)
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
