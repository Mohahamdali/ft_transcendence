from django.test import TestCase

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


class BackendLanguageTests(TestCase):
    def register_with_common_password(self, **cookies):
        for name, value in cookies.items():
            self.client.cookies[name] = value
        return self.client.post(
            "/api/users/register/",
            {"username": "langtest", "email": "lang@example.test", "password": "password"},
            content_type="application/json",
        )

    def test_french_error_from_language_cookie(self):
        response = self.register_with_common_password(django_language="fr")
        self.assertEqual(response.status_code, 400)
        self.assertIn("trop courant", response.json()["error"])

    def test_arabic_error_from_language_cookie(self):
        self.client.cookies["django_language"] = "ar"
        response = self.client.post(
            "/api/users/login/",
            {"email": "nobody@example.test", "password": "wrong-password-1"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["error"], "بيانات الدخول غير صحيحة")

    def test_accept_language_header_is_used_without_cookie(self):
        response = self.client.post(
            "/api/users/login/",
            {"email": "nobody@example.test", "password": "wrong-password-1"},
            content_type="application/json",
            HTTP_ACCEPT_LANGUAGE="fr",
        )
        self.assertEqual(response.json()["error"], "Identifiants incorrects")

    def test_english_stays_the_default(self):
        response = self.register_with_common_password()
        self.assertEqual(response.json()["error"], "This password is too common.")

    def test_emails_use_the_request_language(self):
        from django.core import mail
        from django.contrib.auth import get_user_model

        get_user_model().objects.create_user(
            username="mailer", email="mailer@example.test", password="test-password-123"
        )
        self.client.cookies["django_language"] = "ar"
        self.client.post(
            "/api/users/password-reset/",
            {"email": "mailer@example.test"},
            content_type="application/json",
        )
        self.assertEqual(mail.outbox[-1].subject, "أعد تعيين كلمة المرور")

    def test_shared_answers_follow_the_request_language(self):
        self.client.cookies["django_language"] = "fr"
        reset = self.client.post(
            "/api/users/password-reset/",
            {"email": "nobody@example.test"},
            content_type="application/json",
        )
        self.assertEqual(
            reset.json()["message"],
            "Si cette adresse existe, nous avons envoyé un lien de réinitialisation.",
        )
        resend = self.client.post(
            "/api/users/verify-email/resend/",
            {"email": "nobody@example.test"},
            content_type="application/json",
        )
        self.assertEqual(
            resend.json()["message"],
            "Si ce compte en a besoin, nous avons envoyé un nouveau lien de confirmation.",
        )

    def test_long_email_body_is_translated_once(self):
        from django.core import mail
        from django.contrib.auth import get_user_model

        get_user_model().objects.create_user(
            username="mailer", email="mailer@example.test", password="test-password-123"
        )
        self.client.cookies["django_language"] = "ar"
        self.client.post(
            "/api/users/password-reset/",
            {"email": "mailer@example.test"},
            content_type="application/json",
        )
        body = mail.outbox[-1].body
        self.assertTrue(body.startswith("مرحبًا mailer،"))
        self.assertEqual(body.count("مرحبًا"), 1)
