from smtplib import SMTPException

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from django.utils.translation import gettext, gettext_lazy
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .emails import send_password_reset_email
from ..sessions import revoke_sessions
from ..throttles import PasswordResetEmailThrottle, PasswordResetThrottle

User = get_user_model()

SAME_ANSWER = gettext_lazy("If this email exists, we sent a reset link.")


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([PasswordResetThrottle, PasswordResetEmailThrottle])
def password_reset_request(request):
    data = request.data if isinstance(request.data, dict) else {}
    email = str(data.get("email", "")).strip()
    user = User.objects.filter(email__iexact=email).first() if email else None
    if user is not None and user.is_active:
        try:
            send_password_reset_email(user)
        except (SMTPException, OSError):
            pass
    return Response({"message": SAME_ANSWER})


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([PasswordResetThrottle])
def password_reset_confirm(request):
    data = request.data if isinstance(request.data, dict) else {}
    uid = str(data.get("uid", ""))
    token = str(data.get("token", ""))
    new_password = data.get("new_password")
    if not isinstance(new_password, str) or not new_password:
        return Response({"error": gettext("Please choose a new password.")}, status=status.HTTP_400_BAD_REQUEST)

    try:
        user = User.objects.get(pk=force_str(urlsafe_base64_decode(uid)))
    except (User.DoesNotExist, ValueError, TypeError, OverflowError):
        user = None

    if user is None or not default_token_generator.check_token(user, token):
        return Response({"error": gettext("This link is invalid or expired.")}, status=status.HTTP_400_BAD_REQUEST)

    try:
        validate_password(new_password, user)
    except ValidationError as e:
        return Response({"error": " ".join(e.messages)}, status=status.HTTP_400_BAD_REQUEST)

    user.set_password(new_password)
    user.email_verified = True
    user.save()
    revoke_sessions(user.login_sessions.all())
    return Response({"message": gettext("Password changed. You can log in now.")})
