from django.core import mail

from .helpers import PASSWORD_RESET_URL, VERIFY_EMAIL_RESEND_URL, UsersTestCase, make_user


class ThrottlingTests(UsersTestCase):
    def post_from(self, url, email, remote_addr="203.0.113.5", forwarded_for=None):
        extra = {"REMOTE_ADDR": remote_addr}
        if forwarded_for is not None:
            extra["HTTP_X_FORWARDED_FOR"] = forwarded_for
        return self.client.post(url, {"email": email}, format="json", **extra)

    def test_eleventh_login_is_throttled(self):
        make_user()
        for _ in range(10):
            self.assertEqual(self.login(password="Not-The-Password-9").status_code, 401)
        self.assertEqual(self.login().status_code, 429)

    def test_fourth_password_reset_for_same_email_is_throttled_with_retry_after(self):
        make_user()
        for _ in range(3):
            self.assertEqual(self.post(PASSWORD_RESET_URL, {"email": "alice@example.com"}).status_code, 200)
        response = self.post(PASSWORD_RESET_URL, {"email": "alice@example.com"})
        self.assertEqual(response.status_code, 429)
        self.assertTrue(0 < int(response["Retry-After"]) <= 900)
        self.assertEqual(len(mail.outbox), 3)

    def test_email_limit_ignores_case_and_spaces(self):
        for email in ["a@example.com", "A@Example.com", " a@example.com "]:
            self.assertEqual(self.post(PASSWORD_RESET_URL, {"email": email}).status_code, 200)
        self.assertEqual(self.post(PASSWORD_RESET_URL, {"email": "a@EXAMPLE.com"}).status_code, 429)

    def test_one_blocked_email_does_not_block_another_user(self):
        make_user()
        for _ in range(4):
            self.post(PASSWORD_RESET_URL, {"email": "victim-target@example.com"})
        self.assertEqual(self.post(PASSWORD_RESET_URL, {"email": "alice@example.com"}).status_code, 200)
        self.assertEqual(len(mail.outbox), 1)

    def test_unknown_and_known_email_get_same_answers(self):
        make_user()
        known = [self.post(PASSWORD_RESET_URL, {"email": "alice@example.com"}) for _ in range(4)]
        unknown = [self.post(PASSWORD_RESET_URL, {"email": "nobody@example.com"}) for _ in range(4)]
        self.assertEqual([r.status_code for r in known], [r.status_code for r in unknown])
        self.assertEqual([r.data for r in known[:3]], [r.data for r in unknown[:3]])

    def test_ip_limit_is_per_client_address(self):
        for i in range(20):
            self.assertEqual(self.post_from(PASSWORD_RESET_URL, f"user{i}@example.com").status_code, 200)
        self.assertEqual(self.post_from(PASSWORD_RESET_URL, "user20@example.com").status_code, 429)
        other = self.post_from(PASSWORD_RESET_URL, "user21@example.com", remote_addr="198.51.100.7")
        self.assertEqual(other.status_code, 200)

    def test_client_cannot_escape_ip_limit_with_fake_forwarded_for(self):
        for i in range(20):
            response = self.post_from(
                PASSWORD_RESET_URL, f"user{i}@example.com", forwarded_for=f"10.0.0.{i}, 203.0.113.5"
            )
            self.assertEqual(response.status_code, 200)
        response = self.post_from(PASSWORD_RESET_URL, "user20@example.com", forwarded_for="10.9.9.9, 203.0.113.5")
        self.assertEqual(response.status_code, 429)

    def test_proxy_address_is_used_for_each_client(self):
        for i in range(20):
            self.post_from(PASSWORD_RESET_URL, f"user{i}@example.com", remote_addr="172.18.0.5", forwarded_for="203.0.113.5")
        blocked = self.post_from(PASSWORD_RESET_URL, "x@example.com", remote_addr="172.18.0.5", forwarded_for="203.0.113.5")
        allowed = self.post_from(PASSWORD_RESET_URL, "y@example.com", remote_addr="172.18.0.5", forwarded_for="198.51.100.7")
        self.assertEqual(blocked.status_code, 429)
        self.assertEqual(allowed.status_code, 200)

    def test_fourth_verification_resend_for_same_email_is_throttled_with_retry_after(self):
        make_user(verified=False)
        for _ in range(3):
            self.assertEqual(self.post(VERIFY_EMAIL_RESEND_URL, {"email": "alice@example.com"}).status_code, 200)
        response = self.post(VERIFY_EMAIL_RESEND_URL, {"email": "alice@example.com"})
        self.assertEqual(response.status_code, 429)
        self.assertTrue(0 < int(response["Retry-After"]) <= 900)
        self.assertEqual(len(mail.outbox), 3)

    def test_verification_resend_limit_does_not_block_password_reset(self):
        make_user()
        for _ in range(4):
            self.post(VERIFY_EMAIL_RESEND_URL, {"email": "alice@example.com"})
        self.assertEqual(self.post(PASSWORD_RESET_URL, {"email": "alice@example.com"}).status_code, 200)
