from .helpers import ME_URL, UsersTestCase, make_user

SESSION_URL = "/api/users/session/"


class SessionTests(UsersTestCase):
    def test_visitor_gets_200_and_not_authenticated(self):
        response = self.client.get(SESSION_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"is_authenticated": False})

    def test_logged_in_user_gets_same_body_as_me(self):
        make_user()
        self.assertEqual(self.login().status_code, 200)
        session = self.client.get(SESSION_URL)
        self.assertEqual(session.status_code, 200)
        self.assertEqual(session.json(), self.client.get(ME_URL).json())
        self.assertTrue(session.json()["is_authenticated"])

    def test_me_still_answers_401_to_visitors(self):
        self.assertEqual(self.client.get(ME_URL).status_code, 401)

    def test_only_get_is_allowed(self):
        self.assertEqual(self.post(SESSION_URL).status_code, 405)
