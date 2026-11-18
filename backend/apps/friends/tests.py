from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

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
