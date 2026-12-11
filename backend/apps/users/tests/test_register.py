from unittest import mock

from django.core import mail

from .helpers import PASSWORD, REGISTER_URL, User, UsersTestCase, make_user


class RegisterTests(UsersTestCase):
    def register(self, **overrides):
        data = {"username": "alice", "email": "alice@example.com", "password": PASSWORD}
        data.update(overrides)
        return self.post(REGISTER_URL, {k: v for k, v in data.items() if v is not None})

    def test_register_creates_user_with_hashed_password(self):
        response = self.register()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["username"], "alice")
        self.assertNotIn("password", response.json())
        user = User.objects.get(username="alice")
        self.assertNotEqual(user.password, PASSWORD)
        self.assertTrue(user.check_password(PASSWORD))
        self.assertFalse(user.email_verified)

    def test_register_lowercases_email(self):
        self.register(email="  Alice@Example.COM ")
        self.assertTrue(User.objects.filter(email="alice@example.com").exists())

    def test_duplicate_email_any_case_is_409(self):
        make_user()
        response = self.register(username="bob", email="ALICE@example.com")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["error"], "Email already exists")

    def test_duplicate_username_any_case_is_409(self):
        make_user()
        response = self.register(username="ALICE", email="other@example.com")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["error"], "Username already exists")

    def test_missing_email_is_400(self):
        response = self.register(email=None)
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.exists())

    def test_weak_password_is_400_with_readable_message(self):
        response = self.register(password="password")
        self.assertEqual(response.status_code, 400)
        error = response.json()["error"]
        self.assertNotIn("[", error)
        self.assertIn("too common", error)

    def test_password_similar_to_username_is_400(self):
        response = self.register(username="kettlebluesky", password="kettlebluesky1")
        self.assertEqual(response.status_code, 400)
        self.assertIn("similar", response.json()["error"])

    def test_username_with_at_sign_is_400(self):
        response = self.register(username="al@ce")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.exists())

    def test_register_sends_verification_email(self):
        self.register()
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["alice@example.com"])
        self.assertIn("/api/users/verify-email/?uid=", mail.outbox[0].body)

    def test_register_succeeds_when_email_cannot_be_sent(self):
        with mock.patch("apps.users.views.register.send_verification_email", side_effect=OSError):
            response = self.register()
        self.assertEqual(response.status_code, 201)
        self.assertTrue(User.objects.filter(username="alice").exists())
