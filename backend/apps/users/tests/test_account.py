from django.test import override_settings

from apps.friends.models import Friendship
from apps.notifications.models import Notification
from apps.notifications.services import create_notification
from apps.users.models import UserSettings

from .helpers import NEW_PASSWORD, PASSWORD, TWO_FACTOR_ENABLE_URL, TWO_FACTOR_SETUP_URL
from .helpers import TWO_FACTOR_VERIFY_URL, UsersTestCase, make_user, totp_code
from rest_framework.test import APIClient

SETTINGS_URL = "/api/users/settings/"
PASSWORD_URL = "/api/users/password/"
SESSIONS_URL = "/api/users/sessions/"
CODES_URL = "/api/users/2fa/recovery-codes/"


@override_settings(CHANNEL_LAYERS={"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}})
class AccountTests(UsersTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user()

    def second_device(self):
        client = APIClient()
        client.post("/api/users/login/", {"email": self.user.email, "password": PASSWORD}, format="json")
        return client

    def test_everything_requires_login(self):
        for url in (SETTINGS_URL, SESSIONS_URL):
            self.assertEqual(self.client.get(url).status_code, 403)
        for url in (PASSWORD_URL, CODES_URL):
            self.assertEqual(self.post(url).status_code, 403)

    def test_settings_are_saved_and_checked(self):
        self.login()
        self.assertEqual(self.client.get(SETTINGS_URL).data["call_privacy"], "friends")
        response = self.client.patch(SETTINGS_URL, {"call_privacy": "nobody", "user": 999}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(UserSettings.of(self.user.pk).call_privacy, "nobody")
        self.assertEqual(self.client.patch(SETTINGS_URL, {"call_privacy": "x"}, format="json").status_code, 400)

    def test_password_change_signs_out_other_devices_only(self):
        other = self.second_device()
        self.login()
        self.assertEqual(self.post(PASSWORD_URL, {"current_password": "bad", "new_password": NEW_PASSWORD}).status_code, 400)
        self.assertEqual(self.post(PASSWORD_URL, {"current_password": PASSWORD, "new_password": "123"}).status_code, 400)
        response = self.post(PASSWORD_URL, {"current_password": PASSWORD, "new_password": NEW_PASSWORD})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get(SETTINGS_URL).status_code, 200)
        self.assertEqual(other.get(SETTINGS_URL).status_code, 403)
        self.assertEqual(len(self.client.get(SESSIONS_URL).data), 1)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW_PASSWORD))

    def test_sessions_can_be_listed_and_closed(self):
        other = self.second_device()
        third = self.second_device()
        self.login()
        rows = self.client.get(SESSIONS_URL).data
        self.assertEqual(len(rows), 3)
        self.assertNotIn("session_key", rows[0])
        current = next(row["id"] for row in rows if row["is_current"])
        self.assertEqual(self.client.delete(f"{SESSIONS_URL}{current}/").status_code, 400)

        stranger = make_user("eve", "eve@example.com")
        eve = APIClient()
        eve.force_login(stranger)
        self.assertEqual(eve.delete(f"{SESSIONS_URL}{current}/").status_code, 404)

        other_id = other.get(SESSIONS_URL).data
        other_id = next(row["id"] for row in other_id if row["is_current"])
        self.assertEqual(self.client.delete(f"{SESSIONS_URL}{other_id}/").status_code, 204)
        self.assertEqual(other.get(SETTINGS_URL).status_code, 403)
        self.assertEqual(third.get(SETTINGS_URL).status_code, 200)
        self.assertEqual(self.client.delete(SESSIONS_URL).data["closed"], 1)
        self.assertEqual(third.get(SETTINGS_URL).status_code, 403)

    def test_recovery_code_logs_in_once(self):
        self.login()
        secret = self.post(TWO_FACTOR_SETUP_URL, {"password": PASSWORD}).data["secret"]
        codes = self.post(TWO_FACTOR_ENABLE_URL, {"code": totp_code(secret)}).data["recovery_codes"]
        self.assertEqual(len(set(codes)), 10)
        self.assertFalse(self.user.recovery_codes.filter(code_hash__in=codes).exists())

        self.client = APIClient()
        self.login()
        self.assertEqual(self.post(TWO_FACTOR_VERIFY_URL, {"recovery_code": "aaaaa-aaaaa"}).status_code, 400)
        self.assertEqual(self.post(TWO_FACTOR_VERIFY_URL, {"recovery_code": codes[0].upper()}).status_code, 200)
        self.assertEqual(self.client.get(SETTINGS_URL).data["account"]["recovery_codes_left"], 9)

        self.client = APIClient()
        self.login()
        self.assertEqual(self.post(TWO_FACTOR_VERIFY_URL, {"recovery_code": codes[0]}).status_code, 400)

    def test_account_is_locked_after_many_failures_from_new_addresses(self):
        def attempt(password, ip):
            return APIClient().post(
                "/api/users/login/", {"email": self.user.email, "password": password},
                format="json", REMOTE_ADDR=ip, HTTP_X_REAL_IP=ip, HTTP_X_FORWARDED_FOR=ip,
            ).status_code

        self.assertEqual(attempt(PASSWORD, "10.0.0.1"), 200)
        for number in range(10):
            self.assertEqual(attempt("wrong", f"10.0.1.{number}"), 401)
        self.assertEqual(attempt(PASSWORD, "10.0.2.1"), 429)
        # The owner's known address is not locked out.
        self.assertEqual(attempt(PASSWORD, "10.0.0.1"), 200)

    def test_notification_preferences_are_respected(self):
        friend = make_user("bob", "bob@example.com")
        UserSettings.objects.create(user=self.user, notify_reactions=False)
        kinds = Notification.EventType
        create_notification(recipient=self.user, actor=friend, event_type=kinds.POST_LIKED, message="x", target_url="/")
        create_notification(recipient=self.user, actor=friend, event_type=kinds.COMMENT_REPLIED, message="x", target_url="/")
        self.assertEqual(
            list(Notification.objects.filter(recipient=self.user).values_list("event_type", flat=True)),
            [kinds.COMMENT_REPLIED],
        )

    def test_private_details_are_hidden_on_the_profile(self):
        friend = make_user("bob", "bob@example.com")
        make_user("eve", "eve@example.com")
        Friendship.objects.create(sender=friend, receiver=self.user, status="accepted")
        self.login()
        self.client.patch("/api/profile/me/", {"location": "Rabat", "first_name": "Alice"}, format="json")
        self.client.patch(SETTINGS_URL, {"details_privacy": "friends"}, format="json")
        url = f"/api/profile/users/{self.user.pk}/"
        self.login("bob@example.com")
        self.assertEqual(self.client.get(url).data["location"], "Rabat")
        self.assertEqual(self.client.get(url).data["first_name"], "Alice")
        self.login("eve@example.com")
        self.assertEqual(self.client.get(url).data["location"], "")
