import secrets
from urllib.parse import urlencode

import requests
from django.conf import settings
from django.contrib.auth import get_user_model, login
from django.db import IntegrityError
from django.shortcuts import redirect
from django.views.decorators.http import require_GET
from .two_factor import start_two_factor
from .emails import notify_new_login
User = get_user_model()

AUTHORIZE_URL = "https://api.intra.42.fr/oauth/authorize"
TOKEN_URL = "https://api.intra.42.fr/oauth/token"
ME_URL = "https://api.intra.42.fr/v2/me"


@require_GET
def ft_login(request):
    state = secrets.token_urlsafe(32)
    request.session["oauth_state"] = state

    params = {
        "client_id": settings.FT_CLIENT_ID,
        "redirect_uri": settings.FT_REDIRECT_URI,
        "response_type": "code",
        "scope": "public",
        "state": state,
    }
    return redirect(f"{AUTHORIZE_URL}?{urlencode(params)}")


def _fail():
    return redirect(f"{settings.FRONTEND_URL}/login?error=oauth")


def _find_or_create_user(intra_id, login_name, email):
    user = User.objects.filter(intra_id=intra_id).first()
    if user is not None:
        return user

    user = User.objects.filter(email__iexact=email).first()
    if user is not None:
        if user.intra_id is not None and user.intra_id != intra_id:
            return None
        if not user.email_verified:
            user.set_unusable_password()
            user.two_factor_enabled = False
            user.totp_secret = ""
            user.totp_last_step = None
            user.recovery_codes.all().delete()
        user.intra_id = intra_id
        user.email_verified = True
        user.save()
        return user

    user = User(
        username=_unique_username(login_name),
        email=email,
        intra_id=intra_id,
        email_verified=True,
    )
    user.set_unusable_password()
    user.save()
    return user


def _unique_username(base):
    username = base
    n = 1
    while User.objects.filter(username__iexact=username).exists():
        username = f"{base}{n}"
        n += 1
    return username


@require_GET
def ft_callback(request):
    code = request.GET.get("code")
    state = request.GET.get("state")
    expected = request.session.pop("oauth_state", None)

    if not code or not state or not expected or not secrets.compare_digest(state, expected):
        return _fail()

    try:
        token_res = requests.post(
            TOKEN_URL,
            data={
                "grant_type": "authorization_code",
                "client_id": settings.FT_CLIENT_ID,
                "client_secret": settings.FT_CLIENT_SECRET,
                "code": code,
                "redirect_uri": settings.FT_REDIRECT_URI,
            },
            timeout=10,
        )
        token_res.raise_for_status()
        access_token = token_res.json()["access_token"]

        me_res = requests.get(
            ME_URL,
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=10,
        )
        me_res.raise_for_status()
        me = me_res.json()

        intra_id = me.get("id")
        login_name = me.get("login")
        email = (me.get("email") or "").strip().lower()
    except (requests.RequestException, KeyError, ValueError, TypeError, AttributeError):
        return _fail()

    if not intra_id or not login_name or not email:
        return _fail()

    try:
        user = _find_or_create_user(intra_id, login_name, email)
    except IntegrityError:
        user = None
    if user is None or not user.is_active:
        return _fail()

    if user.two_factor_enabled:
        start_two_factor(request, user)
        return redirect(f"{settings.FRONTEND_URL}/login?step=2fa")
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    notify_new_login(user, request)
    return redirect(f"{settings.FRONTEND_URL}/")