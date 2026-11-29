from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APITestCase

from .models import Like, Post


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
