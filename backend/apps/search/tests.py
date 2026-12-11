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


class SearchPageTwoTests(APITestCase):
    def setUp(self):
        self.viewer = User.objects.create_user(
            username="viewer", email="viewer@example.test", password="test-password-123"
        )
        for name in ("zed1", "zed2"):
            user = User.objects.create_user(
                username=name, email=f"{name}@example.test", password="test-password-123"
            )
            Post.objects.create(author=user, content=f"zed post by {name}")
        self.client.force_authenticate(self.viewer)

    def test_users_page_two(self):
        response = self.client.get("/api/search/?q=zed&type=users&sort=username&page_size=1&page=2")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([user["username"] for user in response.data["users"]["results"]], ["zed2"])
        self.assertIsNotNone(response.data["users"]["previous"])
        self.assertIsNone(response.data["users"]["next"])
        self.assertEqual(response.data["posts"]["count"], 0)

    def test_posts_page_two(self):
        response = self.client.get("/api/search/?q=zed&type=posts&sort=oldest&page_size=1&page=2")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["posts"]["results"][0]["author"]["username"], "zed2")
        self.assertIsNotNone(response.data["posts"]["previous"])
        self.assertEqual(response.data["users"]["count"], 0)

    def test_all_has_one_page_parameter_per_list(self):
        first = self.client.get("/api/search/?q=zed&type=all&sort=username&page_size=1")
        self.assertEqual(first.status_code, 200)
        self.assertIn("users_page=2", first.data["users"]["next"])
        self.assertIn("posts_page=2", first.data["posts"]["next"])

        users_two = self.client.get("/api/search/?q=zed&type=all&sort=username&page_size=1&users_page=2")
        self.assertEqual(users_two.status_code, 200)
        self.assertEqual(users_two.data["users"]["results"][0]["username"], "zed2")
        self.assertEqual(users_two.data["posts"]["results"][0]["author"]["username"], "zed1")

        posts_two = self.client.get("/api/search/?q=zed&type=all&sort=username&page_size=1&posts_page=2")
        self.assertEqual(posts_two.status_code, 200)
        self.assertEqual(posts_two.data["users"]["results"][0]["username"], "zed1")
        self.assertEqual(posts_two.data["posts"]["results"][0]["author"]["username"], "zed2")
