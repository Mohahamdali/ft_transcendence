from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.posts.models import Post


User = get_user_model()


class SearchApiTests(APITestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            username="alice",
            first_name="Alicia",
            email="alice@example.test",
            password="test-password-123",
            is_online=True,
        )
        self.bob = User.objects.create_user(
            username="bob",
            email="bob@example.test",
            password="test-password-123",
            is_online=True,
        )
        self.charlie = User.objects.create_user(
            username="charlie",
            email="charlie@example.test",
            password="test-password-123",
            is_online=False,
        )
        Post.objects.create(author=self.bob, content="Django search is useful")
        Post.objects.create(author=self.charlie, content="Django feeds are fast")
        Post.objects.create(author=self.bob, content="A different topic")

    def test_search_requires_authentication(self):
        response = self.client.get("/api/search/?q=django")
        self.assertEqual(response.status_code, 403)

    def test_search_users_excludes_self_and_exposes_only_public_fields(self):
        self.client.force_authenticate(self.alice)
        response = self.client.get("/api/search/?q=ali&type=users")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["users"]["count"], 0)
        self.assertEqual(response.data["posts"]["count"], 0)

        response = self.client.get("/api/search/?q=bo&type=users&online=true")
        self.assertEqual(response.status_code, 200)
        results = response.data["users"]["results"]
        self.assertEqual([item["username"] for item in results], ["bob"])
        self.assertEqual(set(results[0]), {"id", "username", "is_online"})

    def test_search_posts_supports_author_filter_sort_and_pagination(self):
        self.client.force_authenticate(self.alice)
        response = self.client.get(
            "/api/search/?q=django&type=posts&author=bob&sort=newest&page_size=1"
        )

        self.assertEqual(response.status_code, 200)
        posts = response.data["posts"]
        self.assertEqual(posts["count"], 1)
        self.assertEqual(posts["results"][0]["author"]["username"], "bob")
        self.assertEqual(
            set(posts["results"][0]),
            {"id", "content", "created_at", "author"},
        )
        self.assertIsNone(posts["next"])

    def test_all_search_returns_paginated_user_and_post_results(self):
        self.client.force_authenticate(self.alice)
        response = self.client.get("/api/search/?q=django&type=all&page_size=1")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["users"]["count"], 0)
        self.assertEqual(response.data["posts"]["count"], 2)
        self.assertIsNotNone(response.data["posts"]["next"])

    def test_invalid_query_filters_and_incompatible_sort_are_rejected(self):
        self.client.force_authenticate(self.alice)
        for path in (
            "/api/search/?q=",
            "/api/search/?q=django&online=perhaps",
            "/api/search/?q=django&type=users&sort=newest",
        ):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 400)

    def test_search_users_without_online_filter_includes_online_users(self):
        self.client.force_authenticate(self.alice)
        response = self.client.get("/api/search/?q=bo&type=users")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([user["username"] for user in response.data["users"]["results"]], ["bob"])

    def test_online_false_returns_only_offline_users(self):
        self.client.force_authenticate(self.alice)
        online = self.client.get("/api/search/?q=bo&type=users&online=false")
        offline = self.client.get("/api/search/?q=ch&type=users&online=false")
        self.assertEqual(online.data["users"]["results"], [])
        self.assertEqual([user["username"] for user in offline.data["users"]["results"]], ["charlie"])
