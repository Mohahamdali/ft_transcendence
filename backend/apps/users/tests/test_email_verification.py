import re

from django.conf import settings
from django.core import mail

from .helpers import (
    PASSWORD,
    REGISTER_URL,
    VERIFY_EMAIL_RESEND_URL,
    VERIFY_EMAIL_URL,
    User,
    UsersTestCase,
    make_user,
)


class EmailVerificationTests(UsersTestCase):
    def register(self):
        self.post(REGISTER_URL, {"username": "alice", "email": "alice@example.com", "password": PASSWORD})
        match = re.search(r"/api/users/verify-email/\?uid=([\w-]+)&token=([\w-]+)", mail.outbox[-1].body)
        self.assertIsNotNone(match)
        return match.group(1), match.group(2)

    def verify(self, uid, token):
        return self.client.get(VERIFY_EMAIL_URL, {"uid": uid, "token": token})

    def test_full_flow(self):
        uid, token = self.register()
        self.assertEqual(self.login().status_code, 403)

        response = self.verify(uid, token)
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response["Location"], f"{settings.FRONTEND_URL}/login?verified=1")
        self.assertTrue(User.objects.get(username="alice").email_verified)
        self.assertEqual(self.login().status_code, 200)

    def test_bad_token(self):
        uid, _ = self.register()
        response = self.verify(uid, "abc-123")
        self.assertEqual(response["Location"], f"{settings.FRONTEND_URL}/login?verified=0")
        self.assertFalse(User.objects.get(username="alice").email_verified)

    def test_broken_uid(self):
        _, token = self.register()
        response = self.verify("!!!", token)
        self.assertEqual(response["Location"], f"{settings.FRONTEND_URL}/login?verified=0")

    def test_resend_for_unverified_user(self):
        make_user(verified=False)
        response = self.post(VERIFY_EMAIL_RESEND_URL, {"email": "ALICE@example.com"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)

    def test_resend_gives_same_answer_and_no_mail_otherwise(self):
        make_user(verified=False)
        expected = self.post(VERIFY_EMAIL_RESEND_URL, {"email": "alice@example.com"}).json()
        mail.outbox.clear()
        make_user(username="bob", email="bob@example.com")
        for email in ("nobody@example.com", "bob@example.com", ""):
            response = self.post(VERIFY_EMAIL_RESEND_URL, {"email": email})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), expected)
        self.assertEqual(len(mail.outbox), 0)
