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
