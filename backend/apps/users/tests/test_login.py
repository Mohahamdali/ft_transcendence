from unittest import mock

from .helpers import LOGIN_URL, LOGOUT_URL, ME_URL, PASSWORD, UsersTestCase, make_user


class LoginTests(UsersTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user()

    def test_login_with_email_any_case(self):
        response = self.login(email="  ALICE@Example.com ")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["username"], "alice")
        self.assertNotIn("password", response.json())
        self.assertEqual(int(self.client.session["_auth_user_id"]), self.user.pk)

    def test_wrong_password_and_unknown_email_look_the_same(self):
        wrong = self.login(password="Not-The-Password-9")
        unknown = self.login(email="nobody@example.com")
        self.assertEqual(wrong.status_code, 401)
        self.assertEqual(unknown.status_code, 401)
        self.assertEqual(wrong.json(), unknown.json())

    def test_missing_fields_are_400(self):
        self.assertEqual(self.post(LOGIN_URL, {"password": PASSWORD}).status_code, 400)
        self.assertEqual(self.post(LOGIN_URL, {"email": "alice@example.com"}).status_code, 400)
        self.assertEqual(self.post(LOGIN_URL, {"email": "", "password": ""}).status_code, 400)

    def test_inactive_user_cannot_log_in(self):
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.login().status_code, 401)

    def test_unverified_user_gets_403(self):
        self.user.email_verified = False
        self.user.save()
        response = self.login()
        self.assertEqual(response.status_code, 403)
        self.assertTrue(response.json()["email_not_verified"])
        self.assertNotIn("_auth_user_id", self.client.session)

    def test_unverified_user_with_wrong_password_gets_401(self):
        self.user.email_verified = False
        self.user.save()
        self.assertEqual(self.login(password="Not-The-Password-9").status_code, 401)


class MeAndLogoutTests(UsersTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user()

    def test_me_requires_login(self):
        self.assertEqual(self.client.get(ME_URL).status_code, 401)

    def test_me_returns_current_user(self):
        self.login()
        response = self.client.get(ME_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["username"], "alice")
        self.assertFalse(response.json()["two_factor_enabled"])

    @mock.patch("apps.users.views.logout.force_offline")
    def test_logout_ends_session(self, force_offline):
        self.login()
        response = self.post(LOGOUT_URL)
        self.assertEqual(response.status_code, 200)
        force_offline.assert_called_once_with(self.user.pk)
        self.assertEqual(self.client.get(ME_URL).status_code, 401)

    def test_logout_requires_post(self):
        self.assertEqual(self.client.get(LOGOUT_URL).status_code, 405)
