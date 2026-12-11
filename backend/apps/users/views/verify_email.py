from smtplib import SMTPException

from django.conf import settings
from django.contrib.auth import get_user_model
from django.shortcuts import redirect
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from django.views.decorators.http import require_GET
from django.utils.translation import gettext, gettext_lazy
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from ..throttles import EmailVerificationEmailThrottle, EmailVerificationThrottle
from ..tokens import email_verification_token
from .emails import send_verification_email

User = get_user_model()

SAME_ANSWER = gettext_lazy("If this account needs it, we sent a new confirmation link.")


def _login_redirect(ok):
    return redirect(f"{settings.FRONTEND_URL}/login?verified={1 if ok else 0}")


@require_GET
def verify_email(request):
    uid = request.GET.get("uid", "")
    token = request.GET.get("token", "")

    try:
        user = User.objects.get(pk=force_str(urlsafe_base64_decode(uid)))
    except (User.DoesNotExist, ValueError, TypeError, OverflowError):
        return _login_redirect(False)

    if user.email_verified:
        return _login_redirect(True)

    if not email_verification_token.check_token(user, token):
        return _login_redirect(False)

    user.email_verified = True
    user.save(update_fields=["email_verified"])
    return _login_redirect(True)


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([EmailVerificationThrottle, EmailVerificationEmailThrottle])
def resend_verification_email(request):
    data = request.data if isinstance(request.data, dict) else {}
    email = str(data.get("email", "")).strip()
    user = User.objects.filter(email__iexact=email).first() if email else None
    if user is not None and user.is_active and not user.email_verified:
        try:
            send_verification_email(user)
        except (SMTPException, OSError):
            pass
    return Response({"message": SAME_ANSWER})
