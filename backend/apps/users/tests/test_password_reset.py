import re

from django.conf import settings
from django.core import mail

from .helpers import (
    NEW_PASSWORD,
    PASSWORD_RESET_CONFIRM_URL,
    PASSWORD_RESET_URL,
    UsersTestCase,
    make_user,
)


class PasswordResetTests(UsersTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user(verified=False)

    def request_link(self):
        response = self.post(PASSWORD_RESET_URL, {"email": "ALICE@example.com"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        match = re.search(r"/reset-password\?uid=([\w-]+)&token=([\w-]+)", mail.outbox[0].body)
        self.assertIsNotNone(match)
        self.assertIn(f"{settings.FRONTEND_URL}/reset-password?", mail.outbox[0].body)
        return match.group(1), match.group(2)

    def confirm(self, uid, token, password=NEW_PASSWORD):
        return self.post(PASSWORD_RESET_CONFIRM_URL, {"uid": uid, "token": token, "new_password": password})

    def test_unknown_email_gets_same_answer_and_no_mail(self):
        known = self.post(PASSWORD_RESET_URL, {"email": "alice@example.com"})
        mail.outbox.clear()
        unknown = self.post(PASSWORD_RESET_URL, {"email": "nobody@example.com"})
        self.assertEqual(unknown.status_code, 200)
        self.assertEqual(known.json(), unknown.json())
        self.assertEqual(len(mail.outbox), 0)

    def test_link_works_once(self):
        uid, token = self.request_link()
        response = self.confirm(uid, token)
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW_PASSWORD))
        self.assertTrue(self.user.email_verified)
        self.assertEqual(self.login(password=NEW_PASSWORD).status_code, 200)

        self.assertEqual(self.confirm(uid, token, "Another-Fresh-Pass-8").status_code, 400)

    def test_fake_token(self):
        uid, _ = self.request_link()
        response = self.confirm(uid, "abc-123")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["error"], "This link is invalid or expired.")

    def test_broken_uid(self):
        _, token = self.request_link()
        for uid in ("!!!", "", "bm90LWEtbnVtYmVy"):
            self.assertEqual(self.confirm(uid, token).status_code, 400)

    def test_weak_password(self):
        uid, token = self.request_link()
        response = self.confirm(uid, token, "password")
        self.assertEqual(response.status_code, 400)
        self.assertNotIn("[", response.json()["error"])
        self.user.refresh_from_db()
        self.assertFalse(self.user.check_password("password"))

    def test_missing_password(self):
        uid, token = self.request_link()
        self.assertEqual(self.post(PASSWORD_RESET_CONFIRM_URL, {"uid": uid, "token": token}).status_code, 400)
