from django.contrib.auth import get_user_model
from django.urls import reverse
from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.test import Client, TransactionTestCase
from rest_framework.test import APIClient, APITestCase
from unittest.mock import patch

from apps.friends.models import Friendship
from .models import Like, Post


class PostNotificationTests(APITestCase):
    def test_post_creation_notifies_accepted_friends_via_service(self):
        user_model = get_user_model()
        alice = user_model.objects.create_user(
            username="alice",
            email="alice@example.test",
            password="test-password",
        )
        bob = user_model.objects.create_user(
            username="bob",
            email="bob@example.test",
            password="test-password",
        )
        Friendship.objects.create(
            sender=alice,
            receiver=bob,
            status=Friendship.Status.ACCEPTED,
        )
        self.client.force_authenticate(user=alice)

        with patch("apps.utils.create_notification.requests.post") as post_notification:
            response = self.client.post(
                "/api/posts/",
                {"content": "A new post"},
                format="json",
            )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            post_notification.call_args.kwargs["json"],
            {
                "recipient_id": bob.pk,
                "actor_id": alice.pk,
                "event_type": "post_created",
                "message": "alice created a post.",
                "target_url": "/posts",
            },
        )


class PostReactionTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.user = user_model.objects.create_user(
            username="reactor",
            email="reactor@example.com",
            password="test-password",
        )
        self.post = Post.objects.create(author=self.user, content="A post")
        self.client.force_authenticate(user=self.user)
        self.url = reverse("post-like-toggle", args=[self.post.pk])

    def test_selecting_another_reaction_replaces_existing_reaction(self):
        first_response = self.client.post(
            self.url, {"reaction": Like.Reaction.HAHA}, format="json"
        )
        second_response = self.client.post(
            self.url, {"reaction": Like.Reaction.SAD}, format="json"
        )

        self.assertEqual(first_response.status_code, 200)
        self.assertEqual(second_response.status_code, 200)
        self.assertEqual(Like.objects.filter(post=self.post).count(), 1)
        self.assertEqual(
            Like.objects.get(post=self.post, user=self.user).reaction,
            Like.Reaction.SAD,
        )
        self.assertEqual(
            second_response.data["reaction_counts"],
            {"liked": 0, "haha": 0, "sad": 1, "angry": 0},
        )

    def test_selecting_same_reaction_removes_it(self):
        self.client.post(
            self.url, {"reaction": Like.Reaction.LIKED}, format="json"
        )
        response = self.client.post(
            self.url, {"reaction": Like.Reaction.LIKED}, format="json"
        )

        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data["reaction"])
        self.assertFalse(Like.objects.filter(post=self.post).exists())

    def test_invalid_reaction_is_rejected(self):
        response = self.client.post(
            self.url, {"reaction": "surprised"}, format="json"
        )

        self.assertEqual(response.status_code, 400)
        self.assertFalse(Like.objects.filter(post=self.post).exists())


class PostReactionRealtimeTests(TransactionTestCase):
    def setUp(self):
        notification_request = patch("apps.utils.create_notification.requests.post")
        self.notification_request = notification_request.start()
        self.addCleanup(notification_request.stop)
        user_model = get_user_model()
        self.alice = user_model.objects.create_user(
            username="alice", email="alice@example.com", password="test-password"
        )
        self.bob = user_model.objects.create_user(
            username="bob", email="bob@example.com", password="test-password"
        )
        self.post = Post.objects.create(author=self.bob, content="A post")

    @database_sync_to_async
    def session_cookie(self, user):
        client = Client()
        client.force_login(user)
        return client.cookies["sessionid"].value

    @database_sync_to_async
    def toggle_reaction(self, reaction):
        client = APIClient()
        client.force_authenticate(user=self.alice)
        return client.post(
            reverse("post-like-toggle", args=[self.post.pk]),
            {"reaction": reaction},
            format="json",
        )

    async def test_like_and_unlike_broadcast_to_another_user(self):
        from config.asgi import application

        session_id = await self.session_cookie(self.bob)
        socket = WebsocketCommunicator(
            application,
            "/ws/profile-updates/",
            headers=[
                (b"origin", b"https://localhost"),
                (b"cookie", f"sessionid={session_id}".encode()),
            ],
        )
        self.assertTrue((await socket.connect())[0])
        self.assertEqual(
            (await socket.receive_json_from())["type"], "user.status"
        )

        async def reaction_event():
            for _ in range(5):
                event = await socket.receive_json_from()
                if event["type"] == "post.reaction":
                    return event
            self.fail("No post reaction event was broadcast")

        liked = await self.toggle_reaction(Like.Reaction.LIKED)
        self.assertEqual(liked.status_code, 200)
        like_event = await reaction_event()
        self.assertEqual(like_event["type"], "post.reaction")
        self.assertEqual(like_event["post_id"], self.post.pk)
        self.assertEqual(like_event["user_id"], self.alice.pk)
        self.assertEqual(like_event["reaction"], Like.Reaction.LIKED)
        self.assertEqual(like_event["reaction_counts"]["liked"], 1)

        unliked = await self.toggle_reaction(None)
        self.assertEqual(unliked.status_code, 200)
        unlike_event = await reaction_event()
        self.assertIsNone(unlike_event["reaction"])
        self.assertEqual(unlike_event["reaction_counts"]["liked"], 0)
        await socket.disconnect()


class ProfilePostsAndPhotosTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.alice = user_model.objects.create_user(
            username="alice",
            email="alice@example.com",
            password="test-password",
        )
        self.bob = user_model.objects.create_user(
            username="bob",
            email="bob@example.com",
            password="test-password",
        )
        self.alice_post = Post.objects.create(author=self.alice, content="Alice post")
        self.bob_post = Post.objects.create(author=self.bob, content="Bob post")
        self.client.force_authenticate(user=self.alice)

    def test_filter_posts_by_author(self):
        response = self.client.get(f"/api/posts/?author={self.bob.pk}")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["results"]), 1)
        self.assertEqual(response.data["results"][0]["author"], "bob")

    def test_user_photos_returns_only_image_attachments_for_user(self):
        self.alice_post.attachments.create(
            file="posts/2026/11/28/photo.png",
            file_name="photo.png",
            file_type="image/png",
            file_size=123,
        )
        self.alice_post.attachments.create(
            file="posts/2026/11/28/doc.pdf",
            file_name="doc.pdf",
            file_type="application/pdf",
            file_size=456,
        )
        self.bob_post.attachments.create(
            file="posts/2026/11/28/bob.jpg",
            file_name="bob.jpg",
            file_type="image/jpeg",
            file_size=789,
        )

        response = self.client.get(f"/api/posts/users/{self.alice.pk}/photos/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["file_name"], "photo.png")
