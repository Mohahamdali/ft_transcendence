import pyotp
from django.core.cache import cache

from .helpers import (
    ME_URL,
    TWO_FACTOR_DISABLE_URL,
    TWO_FACTOR_ENABLE_URL,
    TWO_FACTOR_SETUP_URL,
    TWO_FACTOR_VERIFY_URL,
    User,
    UsersTestCase,
    make_user,
    totp_code,
)


def wrong_code(secret):
    valid = {totp_code(secret, offset) for offset in (-30, 0, 30)}
    return next(f"{n:06d}" for n in range(1000000) if f"{n:06d}" not in valid)


class TwoFactorSetupTests(UsersTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user()
        self.client.force_login(self.user)

    def test_setup_then_enable_with_real_code(self):
        response = self.post(TWO_FACTOR_SETUP_URL)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["qr_code"].startswith("data:image/png;base64,"))
        secret = response.json()["secret"]
        self.user.refresh_from_db()
        self.assertEqual(self.user.totp_secret, secret)

        response = self.post(TWO_FACTOR_ENABLE_URL, {"code": totp_code(secret)})
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.two_factor_enabled)

    def test_enable_with_wrong_code(self):
        secret = self.post(TWO_FACTOR_SETUP_URL).json()["secret"]
        response = self.post(TWO_FACTOR_ENABLE_URL, {"code": wrong_code(secret)})
        self.assertEqual(response.status_code, 400)
        self.user.refresh_from_db()
        self.assertFalse(self.user.two_factor_enabled)

    def test_setup_requires_login(self):
        self.client.logout()
        self.assertEqual(self.post(TWO_FACTOR_SETUP_URL).status_code, 403)

    def test_same_code_cannot_be_used_twice(self):
        secret = self.post(TWO_FACTOR_SETUP_URL).json()["secret"]
        code = totp_code(secret)
        self.assertEqual(self.post(TWO_FACTOR_ENABLE_URL, {"code": code}).status_code, 200)
        response = self.post(TWO_FACTOR_DISABLE_URL, {"code": code})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["error"], "Invalid code")
        self.user.refresh_from_db()
        self.assertTrue(self.user.two_factor_enabled)

    def test_disable(self):
        secret = self.post(TWO_FACTOR_SETUP_URL).json()["secret"]
        self.post(TWO_FACTOR_ENABLE_URL, {"code": totp_code(secret)})
        response = self.post(TWO_FACTOR_DISABLE_URL, {"code": totp_code(secret, 30)})
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertFalse(self.user.two_factor_enabled)
        self.assertEqual(self.user.totp_secret, "")


class TwoFactorLoginTests(UsersTestCase):
    def setUp(self):
        super().setUp()
        self.secret = pyotp.random_base32()
        self.user = make_user(two_factor_enabled=True, totp_secret=self.secret)

    def test_login_asks_for_code_then_verify_logs_in(self):
        response = self.login()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"two_factor_required": True})
        self.assertEqual(self.client.get(ME_URL).status_code, 401)

        response = self.post(TWO_FACTOR_VERIFY_URL, {"code": totp_code(self.secret)})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get(ME_URL).status_code, 200)

    def test_wrong_code(self):
        self.login()
        response = self.post(TWO_FACTOR_VERIFY_URL, {"code": wrong_code(self.secret)})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.client.get(ME_URL).status_code, 401)

    def test_verify_without_pending_login(self):
        response = self.post(TWO_FACTOR_VERIFY_URL, {"code": totp_code(self.secret)})
        self.assertEqual(response.status_code, 401)

    def test_five_wrong_codes_end_the_pending_login(self):
        self.login()
        bad = wrong_code(self.secret)
        for _ in range(4):
            self.assertEqual(self.post(TWO_FACTOR_VERIFY_URL, {"code": bad}).status_code, 400)
        response = self.post(TWO_FACTOR_VERIFY_URL, {"code": bad})
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["error"], "Too many attempts. Login again")

        cache.clear()
        response = self.post(TWO_FACTOR_VERIFY_URL, {"code": totp_code(self.secret)})
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.client.get(ME_URL).status_code, 401)

    def test_code_used_for_login_cannot_be_replayed(self):
        code = totp_code(self.secret)
        self.login()
        self.assertEqual(self.post(TWO_FACTOR_VERIFY_URL, {"code": code}).status_code, 200)
        self.client.logout()
        self.login()
        self.assertEqual(self.post(TWO_FACTOR_VERIFY_URL, {"code": code}).status_code, 400)
        self.assertIsNotNone(User.objects.get(pk=self.user.pk).totp_last_step)
