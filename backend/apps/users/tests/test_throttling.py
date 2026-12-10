from .helpers import PASSWORD_RESET_URL, UsersTestCase, make_user


class ThrottlingTests(UsersTestCase):
    def test_eleventh_login_is_throttled(self):
        make_user()
        for _ in range(10):
            self.assertEqual(self.login(password="Not-The-Password-9").status_code, 401)
        self.assertEqual(self.login().status_code, 429)

    def test_sixth_password_reset_request_is_throttled(self):
        for _ in range(5):
            self.assertEqual(self.post(PASSWORD_RESET_URL, {"email": "a@example.com"}).status_code, 200)
        self.assertEqual(self.post(PASSWORD_RESET_URL, {"email": "a@example.com"}).status_code, 429)
