from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from django.utils.translation import gettext

from ..tokens import email_verification_token


def _uid(user):
    return urlsafe_base64_encode(force_bytes(user.pk))


def send_verification_email(user):
    token = email_verification_token.make_token(user)
    link = f"{settings.FRONTEND_URL}/api/users/verify-email/?uid={_uid(user)}&token={token}"
    send_mail(
        gettext("Confirm your email"),
        gettext("Hi %(username)s,\n\nClick this link to confirm your email:\n%(link)s\n")
        % {"username": user.username, "link": link},
        None,
        [user.email],
    )


def send_password_reset_email(user):
    token = default_token_generator.make_token(user)
    link = f"{settings.FRONTEND_URL}/reset-password?uid={_uid(user)}&token={token}"
    send_mail(
        gettext("Reset your password"),
        gettext(
            "Hi %(username)s,\n\nClick this link to choose a new password:\n%(link)s\n\n"
            "If you didn't ask for this, ignore this email.\n"
        )
        % {"username": user.username, "link": link},
        None,
        [user.email],
    )


def send_data_export_email(user):
    send_mail(
        subject=gettext("Your data was exported"),
        message=gettext(
            "Hi %(username)s,\n\n"
            "A copy of your personal data was just downloaded from your account.\n\n"
            "If this wasn't you, change your password right away."
        )
        % {"username": user.username},
        from_email=None,
        recipient_list=[user.email],
    )


def send_account_deleted_email(email, username):
    send_mail(
        subject=gettext("Your account was deleted"),
        message=gettext(
            "Hi %(username)s,\n\n"
            "Your account and your personal data were deleted.\n\n"
            "Goodbye!"
        )
        % {"username": username},
        from_email=None,
        recipient_list=[email],
    )
