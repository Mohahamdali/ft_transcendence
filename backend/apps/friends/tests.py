from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase
from unittest.mock import AsyncMock, call, patch

from .models import Friendship

User = get_user_model()


class FriendshipApiTests(APITestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            username="alice", email="alice@example.test", password="test-password-123"
        )
        self.bob = User.objects.create_user(
            username="bob", email="bob@example.test", password="test-password-123"
        )
        notification_request = patch("apps.utils.create_notification.requests.post")
        self.notification_request = notification_request.start()
        self.addCleanup(notification_request.stop)

    def test_send_and_accept_request(self):
        self.client.force_authenticate(self.alice)
        response = self.client.post(
            "/api/friends/send-request/", {"receiver_id": self.bob.pk}, format="json"
        )
        self.assertEqual(response.status_code, 201)
        request_id = response.data["id"]
        self.assertEqual(Friendship.objects.get(pk=request_id).status, "pending")

        self.client.force_authenticate(self.bob)
        response = self.client.post(f"/api/friends/accept-request/{request_id}/", {}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "accepted")

        self.assertEqual(Friendship.objects.filter(status="accepted").count(), 1)
        self.assertEqual(self.client.get("/api/friends/").status_code, 200)

    def test_sending_request_creates_notification_via_service(self):
        self.client.force_authenticate(self.alice)

        response = self.client.post(
            "/api/friends/send-request/",
            {"receiver_id": self.bob.pk},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            self.notification_request.call_args.kwargs["json"],
            {
                "recipient_id": self.bob.pk,
                "actor_id": self.alice.pk,
                "event_type": "friend_request",
                "message": "alice sent you a friend request.",
                "target_url": "/friends",
            },
        )

    def test_friendship_changes_are_broadcast_to_both_users(self):
        channel_layer = type("ChannelLayer", (), {})()
        channel_layer.group_send = AsyncMock()
        self.client.force_authenticate(self.alice)

        with patch("apps.friends.views.get_channel_layer", return_value=channel_layer):
            with self.captureOnCommitCallbacks(execute=True):
                sent = self.client.post(
                    "/api/friends/send-request/",
                    {"receiver_id": self.bob.pk},
                    format="json",
                )
                self.assertEqual(sent.status_code, 201)

                self.client.force_authenticate(self.bob)
                accepted = self.client.post(
                    f"/api/friends/accept-request/{sent.data['id']}/",
                    {},
                    format="json",
                )
                self.assertEqual(accepted.status_code, 200)

        self.assertEqual(
            channel_layer.group_send.await_args_list,
            [
                call(
                    "profile_updates",
                    {
                        "type": "friends.changed",
                        "user_ids": [self.alice.pk, self.bob.pk],
                    },
                ),
                call(
                    "profile_updates",
                    {
                        "type": "friends.changed",
                        "user_ids": [self.alice.pk, self.bob.pk],
                    },
                ),
            ],
        )

    def test_reject_request_is_saved_and_visible_to_sender(self):
        friendship = Friendship.objects.create(sender=self.alice, receiver=self.bob)
        self.client.force_authenticate(self.bob)
        response = self.client.post(f"/api/friends/reject-request/{friendship.pk}/", {}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "rejected")

        self.client.force_authenticate(self.alice)
        sent = self.client.get("/api/friends/sent-requests/")
        self.assertEqual(sent.status_code, 200)
        self.assertEqual(sent.data[0]["status"], "rejected")

    def test_cannot_send_request_to_self(self):
        self.client.force_authenticate(self.alice)
        response = self.client.post(
            "/api/friends/send-request/", {"receiver_id": self.alice.pk}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_get_user_friends_with_mutual_counts(self):
        carol = User.objects.create_user(
            username="carol", email="carol@example.test", password="test-password-123"
        )
        dave = User.objects.create_user(
            username="dave", email="dave@example.test", password="test-password-123"
        )
        # alice <-> bob, alice <-> carol, bob <-> carol, bob <-> dave
        Friendship.objects.create(
            sender=self.alice, receiver=self.bob, status=Friendship.Status.ACCEPTED
        )
        Friendship.objects.create(
            sender=self.alice, receiver=carol, status=Friendship.Status.ACCEPTED
        )
        Friendship.objects.create(
            sender=self.bob, receiver=carol, status=Friendship.Status.ACCEPTED
        )
        Friendship.objects.create(
            sender=self.bob, receiver=dave, status=Friendship.Status.ACCEPTED
        )

        self.client.force_authenticate(self.alice)
        response = self.client.get(f"/api/friends/user/{self.bob.pk}/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["friends_count"], 3)
        self.assertEqual(response.data["mutual_count"], 1)  # carol
        by_name = {f["username"]: f for f in response.data["friends"]}
        self.assertEqual(by_name["carol"]["mutual_count"], 1)  # bob is mutual
        self.assertEqual(by_name["dave"]["mutual_count"], 1)  # bob is mutual