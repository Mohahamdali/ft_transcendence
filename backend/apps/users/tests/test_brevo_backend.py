from unittest import mock

import requests
from django.core import mail
from django.test import SimpleTestCase, override_settings

BREVO_SETTINGS = {
    "EMAIL_BACKEND": "apps.users.brevo_backend.BrevoEmailBackend",
    "BREVO_API_KEY": "test-key",
    "BREVO_SENDER_EMAIL": "sender@example.com",
    "BREVO_SENDER_NAME": "Connecta",
}


@override_settings(**BREVO_SETTINGS)
class BrevoBackendTests(SimpleTestCase):
    @mock.patch("apps.users.brevo_backend.requests.post")
    def test_sends_through_brevo_api(self, post):
        post.return_value.raise_for_status.return_value = None
        sent = mail.get_connection().send_messages(
            [mail.EmailMessage("Hello", "Body text", None, ["alice@example.com"])]
        )
        self.assertEqual(sent, 1)
        url = post.call_args.args[0]
        kwargs = post.call_args.kwargs
        self.assertEqual(url, "https://api.brevo.com/v3/smtp/email")
        self.assertEqual(kwargs["headers"]["api-key"], "test-key")
        self.assertEqual(kwargs["json"]["sender"], {"name": "Connecta", "email": "sender@example.com"})
        self.assertEqual(kwargs["json"]["to"], [{"email": "alice@example.com"}])
        self.assertEqual(kwargs["json"]["subject"], "Hello")
        self.assertEqual(kwargs["json"]["textContent"], "Body text")

    @mock.patch("apps.users.brevo_backend.requests.post", side_effect=requests.ConnectionError)
    def test_failure_raises_an_oserror(self, post):
        with self.assertRaises(OSError):
            mail.get_connection().send_messages(
                [mail.EmailMessage("Hello", "Body", None, ["alice@example.com"])]
            )

    @mock.patch("apps.users.brevo_backend.requests.post", side_effect=requests.ConnectionError)
    def test_fail_silently_returns_zero(self, post):
        connection = mail.get_connection(fail_silently=True)
        sent = connection.send_messages([mail.EmailMessage("Hello", "Body", None, ["alice@example.com"])])
        self.assertEqual(sent, 0)

    @mock.patch("apps.users.brevo_backend.requests.post")
    def test_message_without_recipient_is_skipped(self, post):
        sent = mail.get_connection().send_messages([mail.EmailMessage("Hello", "Body", None, [])])
        self.assertEqual(sent, 0)
        post.assert_not_called()
