from unittest import mock

import pyotp
from django.conf import settings

from .helpers import (
    FT_CALLBACK_URL,
    FT_LOGIN_URL,
    ME_URL,
    PASSWORD,
    User,
    UsersTestCase,
    make_user,
)


def fake_response(payload):
    response = mock.Mock()
    response.json.return_value = payload
    response.raise_for_status.return_value = None
    return response


class FortyTwoOAuthTests(UsersTestCase):
    def callback(self, me, state=None):
        self.client.get(FT_LOGIN_URL)
        expected = self.client.session["oauth_state"]
        with mock.patch("apps.users.views.oauth42.requests.post") as post, mock.patch(
            "apps.users.views.oauth42.requests.get"
        ) as get:
            post.return_value = fake_response({"access_token": "fake-token"})
            get.return_value = fake_response(me)
            return self.client.get(
                FT_CALLBACK_URL, {"code": "fake-code", "state": state or expected}
            )

    def assertRedirectsTo(self, response, path):
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response["Location"], f"{settings.FRONTEND_URL}{path}")

    def me(self, intra_id=4242, login="alice42", email="alice@example.com"):
        return {"id": intra_id, "login": login, "email": email}

    def test_login_redirects_to_42_with_state(self):
        response = self.client.get(FT_LOGIN_URL)
        self.assertEqual(response.status_code, 302)
        self.assertIn("api.intra.42.fr/oauth/authorize", response["Location"])
        self.assertIn(self.client.session["oauth_state"], response["Location"])

    def test_new_user_is_created_verified_without_password(self):
        response = self.callback(self.me(email="  New@Example.COM "))
        self.assertRedirectsTo(response, "/")
        user = User.objects.get(intra_id=4242)
        self.assertEqual(user.email, "new@example.com")
        self.assertEqual(user.username, "alice42")
        self.assertTrue(user.email_verified)
        self.assertFalse(user.has_usable_password())
        self.assertEqual(self.client.get(ME_URL).status_code, 200)

    def test_same_user_twice(self):
        self.callback(self.me())
        self.client.logout()
        response = self.callback(self.me())
        self.assertRedirectsTo(response, "/")
        self.assertEqual(User.objects.count(), 1)

    def test_username_taken_gets_suffix(self):
        make_user(username="alice42", email="someone@example.com")
        self.callback(self.me())
        self.assertEqual(User.objects.get(intra_id=4242).username, "alice421")

    def test_wrong_state_is_refused(self):
        response = self.callback(self.me(), state="not-the-state")
        self.assertRedirectsTo(response, "/login?error=oauth")
        self.assertFalse(User.objects.exists())

    def test_malformed_42_response_is_refused(self):
        response = self.callback(["not", "a", "dict"])
        self.assertRedirectsTo(response, "/login?error=oauth")

    def test_unverified_account_with_same_email_is_taken_back(self):
        squatter_secret = pyotp.random_base32()
        make_user(
            username="squatter",
            email="Alice@Example.com",
            verified=False,
            two_factor_enabled=True,
            totp_secret=squatter_secret,
        )
        response = self.callback(self.me())
        self.assertRedirectsTo(response, "/")

        user = User.objects.get(username="squatter")
        self.assertEqual(user.intra_id, 4242)
        self.assertTrue(user.email_verified)
        self.assertFalse(user.has_usable_password())
        self.assertFalse(user.two_factor_enabled)
        self.assertEqual(user.totp_secret, "")

        self.client.logout()
        self.assertEqual(self.login(email="alice@example.com").status_code, 401)

    def test_verified_account_keeps_its_password(self):
        make_user()
        response = self.callback(self.me())
        self.assertRedirectsTo(response, "/")
        user = User.objects.get(username="alice")
        self.assertEqual(user.intra_id, 4242)
        self.assertTrue(user.check_password(PASSWORD))

    def test_account_linked_to_another_42_id_is_refused(self):
        make_user(intra_id=1111)
        response = self.callback(self.me(intra_id=2222))
        self.assertRedirectsTo(response, "/login?error=oauth")
        self.assertEqual(User.objects.get(username="alice").intra_id, 1111)
        self.assertEqual(self.client.get(ME_URL).status_code, 401)

    def test_two_factor_user_is_sent_to_code_step(self):
        make_user(intra_id=4242, two_factor_enabled=True, totp_secret=pyotp.random_base32())
        response = self.callback(self.me())
        self.assertRedirectsTo(response, "/login?step=2fa")
        self.assertEqual(self.client.get(ME_URL).status_code, 401)
        self.assertIn("2fa_user_id", self.client.session)
