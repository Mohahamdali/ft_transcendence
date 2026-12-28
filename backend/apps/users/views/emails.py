from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from django.utils.translation import gettext
from smtplib import SMTPException
from django.utils import timezone
from ..models import UserSettings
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

def describe_device(user_agent):
    ua = user_agent.lower()
    if "edg/" in ua:
        browser = "Edge"
    elif "chrome/" in ua:
        browser = "Chrome"
    elif "firefox/" in ua:
        browser = "Firefox"
    elif "safari/" in ua:
        browser = "Safari"
    else:
        browser = "an unknown browser"
    if "android" in ua:
        system = "Android"
    elif "iphone" in ua or "ipad" in ua:
        system = "iOS"
    elif "windows" in ua:
        system = "Windows"
    elif "mac os" in ua:
        system = "macOS"
    elif "linux" in ua:
        system = "Linux"
    else:
        system = "an unknown system"
    return f"{browser} on {system}"

def send_new_login_email(user, request):
    device = describe_device(request.META.get("HTTP_USER_AGENT", ""))
    ip = request.META.get("HTTP_X_REAL_IP") or request.META.get("REMOTE_ADDR", "unknown")
    when = timezone.now().strftime("%Y-%m-%d %H:%M UTC")
    reset_link = f"{settings.FRONTEND_URL}/forgot-password"
    send_mail(
        "New login to your Connecta account",
        f"Hi {user.username},\n\n"
        f"Someone just logged in to your account.\n\n"
        f"Device: {device}\n"
        f"IP address: {ip}\n"
        f"Time: {when}\n\n"
        f"If this was you, you can ignore this email.\n"
        f"If it wasn't you, reset your password now: {reset_link}\n",
        None,
        [user.email],
    )

def notify_new_login(user, request):
    if not UserSettings.of(user.pk).login_alerts:
        return
    try:
        send_new_login_email(user, request)
    except (SMTPException, OSError):
        pass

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
