import time

import pyotp
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

User = get_user_model()

REGISTER_URL = "/api/users/register/"
LOGIN_URL = "/api/users/login/"
LOGOUT_URL = "/api/users/logout/"
ME_URL = "/api/users/me/"
TWO_FACTOR_SETUP_URL = "/api/users/2fa/setup/"
TWO_FACTOR_ENABLE_URL = "/api/users/2fa/enable/"
TWO_FACTOR_DISABLE_URL = "/api/users/2fa/disable/"
TWO_FACTOR_VERIFY_URL = "/api/users/2fa/verify/"
FT_LOGIN_URL = "/api/users/auth/42/login/"
FT_CALLBACK_URL = "/api/users/auth/42/callback/"
EXPORT_URL = "/api/users/me/export/"
DELETE_URL = "/api/users/me/delete/"
PASSWORD_RESET_URL = "/api/users/password-reset/"
PASSWORD_RESET_CONFIRM_URL = "/api/users/password-reset/confirm/"
VERIFY_EMAIL_URL = "/api/users/verify-email/"
VERIFY_EMAIL_RESEND_URL = "/api/users/verify-email/resend/"

PASSWORD = "Blue-Kettle-Orbit-42"
NEW_PASSWORD = "Quiet-Harbor-Lantern-7"


def make_user(username="alice", email="alice@example.com", password=PASSWORD, verified=True, **extra):
    return User.objects.create_user(
        username=username,
        email=email,
        password=password,
        email_verified=verified,
        **extra,
    )


def totp_code(secret, offset=0):
    return pyotp.TOTP(secret).at(time.time() + offset)


class UsersTestCase(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def post(self, url, data=None):
        return self.client.post(url, data if data is not None else {}, format="json")

    def login(self, email="alice@example.com", password=PASSWORD):
        return self.post(LOGIN_URL, {"email": email, "password": password})
