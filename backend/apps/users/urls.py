from django.urls import path
from .views.account import change_password, session_detail, sessions, user_settings
from .views.gdpr import delete_my_account, export_my_data
from .views.password_reset import password_reset_request, password_reset_confirm
from .views.verify_email import verify_email, resend_verification_email
from .views.register import register
from .views.login import login_view
from .views.logout import logout_view
from .views.me import current_session, current_user
from.views.csrf import csrf_token
from .views.oauth42 import ft_login, ft_callback
from .views.two_factor import (
    two_factor_setup,
    two_factor_enable,
    two_factor_disable,
    recovery_codes,
    two_factor_verify,
)

urlpatterns = [
    path("register/", register, name="register"),
    path("login/", login_view, name="login") ,
    path("logout/",logout_view, name ="logout") ,
    path("me/",current_user, name="current_user"),
    path("session/", current_session, name="current_session"),
    path("csrf/", csrf_token, name="csrf"),
    path("auth/42/login/", ft_login),
    path("auth/42/callback/", ft_callback),
    path("2fa/setup/", two_factor_setup),
    path("2fa/enable/", two_factor_enable),
    path("2fa/disable/", two_factor_disable),
    path("2fa/verify/", two_factor_verify),
    path("2fa/recovery-codes/", recovery_codes),
    path("settings/", user_settings),
    path("password/", change_password),
    path("sessions/", sessions),
    path("sessions/<int:session_id>/", session_detail),
    path("me/export/", export_my_data),
    path("me/delete/", delete_my_account),
    path("password-reset/", password_reset_request),
    path("password-reset/confirm/", password_reset_confirm),
    path("verify-email/", verify_email),
    path("verify-email/resend/", resend_verification_email),
]
