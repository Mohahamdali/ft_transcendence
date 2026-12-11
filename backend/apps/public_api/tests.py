from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.test import APIClient, APITestCase

from apps.friends.models import Friendship
from apps.notifications.models import Notification
from apps.posts.models import Post

from .models import ApiKey

User = get_user_model()
PASSWORD = "Blue-Kettle-Orbit-42"


class PublicApiTestCase(APITestCase):
    def setUp(self):
        cache.clear()
        self.alice = User.objects.create_user(username="alice", email="alice@example.com", password=PASSWORD, email_verified=True)
        self.bob = User.objects.create_user(username="bob", email="bob@example.com", password=PASSWORD, email_verified=True)
        self.alice_key = ApiKey.issue(self.alice, "script")[1]
        self.bob_key = ApiKey.issue(self.bob, "script")[1]
        self.api = APIClient()

    def call(self, method, path, key=None, data=None):
        headers = {"HTTP_X_API_KEY": key} if key else {}
        return getattr(self.api, method)(f"/api/public/v1/{path}", data, format="json", **headers)


class ApiKeyStorageTests(PublicApiTestCase):
    def test_only_a_hash_is_stored(self):
        stored = ApiKey.objects.get(owner=self.alice)
        secret = self.alice_key.split("_", 2)[2]
        self.assertNotIn(secret, stored.key_hash)
        self.assertEqual(len(stored.key_hash), 64)

    def test_missing_wrong_and_revoked_keys_are_refused(self):
        self.assertEqual(self.call("get", "posts/").status_code, 401)
        self.assertEqual(self.call("get", "posts/", key=self.alice_key + "x").status_code, 401)
        self.assertEqual(self.call("get", "posts/", key="cnk_nothing_here").status_code, 401)
        ApiKey.objects.filter(owner=self.alice).update(revoked_at="2026-01-01T00:00:00Z")
        self.assertEqual(self.call("get", "posts/", key=self.alice_key).status_code, 401)

    def test_session_cookie_is_not_enough(self):
        self.api.force_login(self.alice)
        self.assertEqual(self.call("get", "posts/").status_code, 401)

    def test_index_documents_every_endpoint(self):
        response = self.call("get", "")
        self.assertEqual(response.status_code, 200)
        methods = {endpoint["method"] for endpoint in response.json()["endpoints"]}
        self.assertEqual(methods, {"GET", "POST", "PUT", "DELETE"})
        self.assertGreaterEqual(len(response.json()["endpoints"]), 5)


class PublicPostsTests(PublicApiTestCase):
    def test_create_read_update_delete(self):
        Friendship.objects.create(sender=self.alice, receiver=self.bob, status=Friendship.Status.ACCEPTED)
        created = self.call("post", "posts/", key=self.alice_key, data={"content": "hello from the API"})
        self.assertEqual(created.status_code, 201)
        post_id = created.json()["id"]
        self.assertTrue(Notification.objects.filter(recipient=self.bob, event_type="post_created").exists())

        listed = self.call("get", f"posts/?author={self.alice.pk}", key=self.alice_key)
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.json()["results"][0]["id"], post_id)
        self.assertEqual(self.call("get", f"posts/{post_id}/", key=self.bob_key).json()["content"], "hello from the API")

        updated = self.call("put", f"posts/{post_id}/", key=self.alice_key, data={"content": "edited"})
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(Post.objects.get(pk=post_id).content, "edited")

        self.assertEqual(self.call("delete", f"posts/{post_id}/", key=self.alice_key).status_code, 204)
        self.assertFalse(Post.objects.filter(pk=post_id).exists())

    def test_only_the_author_can_change_a_post(self):
        post = Post.objects.create(author=self.alice, content="mine")
        self.assertEqual(self.call("put", f"posts/{post.pk}/", key=self.bob_key, data={"content": "x"}).status_code, 403)
        self.assertEqual(self.call("delete", f"posts/{post.pk}/", key=self.bob_key).status_code, 403)
        self.assertTrue(Post.objects.filter(pk=post.pk, content="mine").exists())

    def test_empty_post_is_refused(self):
        self.assertEqual(self.call("post", "posts/", key=self.alice_key, data={"content": "  "}).status_code, 400)


class PublicProfileTests(PublicApiTestCase):
    def test_read_and_update_my_profile(self):
        self.assertEqual(self.call("get", "me/", key=self.alice_key).json()["username"], "alice")
        response = self.call("put", "me/", key=self.alice_key, data={"bio": "API bio", "location": "Rabat"})
        self.assertEqual(response.status_code, 200)
        self.alice.refresh_from_db()
        self.assertEqual(self.alice.bio, "API bio")

    def test_bad_birth_date_is_refused(self):
        self.assertEqual(self.call("put", "me/", key=self.alice_key, data={"date_of_birth": "2999-01-01"}).status_code, 400)

    def test_friends_list(self):
        Friendship.objects.create(sender=self.alice, receiver=self.bob, status=Friendship.Status.ACCEPTED)
        response = self.call("get", "friends/", key=self.alice_key)
        self.assertEqual(response.json(), [{"id": self.bob.pk, "username": "bob", "is_online": False}])


class PublicApiRateLimitTests(PublicApiTestCase):
    def test_each_key_is_limited(self):
        from unittest import mock

        from .throttling import ApiKeyRateThrottle

        with mock.patch.object(ApiKeyRateThrottle, "THROTTLE_RATES", {"public_api": "3/minute"}):
            codes = [self.call("get", "friends/", key=self.alice_key).status_code for _ in range(4)]
            self.assertEqual(codes, [200, 200, 200, 429])
            self.assertEqual(self.call("get", "friends/", key=self.bob_key).status_code, 200)


class KeyManagementTests(PublicApiTestCase):
    def test_create_list_and_revoke(self):
        self.api.force_login(self.alice)
        created = self.api.post("/api/public/keys/", {"name": "my bot"}, format="json")
        self.assertEqual(created.status_code, 201)
        raw_key = created.json()["key"]
        self.assertTrue(raw_key.startswith("cnk_"))
        listed = self.api.get("/api/public/keys/").json()
        self.assertTrue(all("key" not in item and "key_hash" not in item for item in listed))

        self.api.logout()
        self.assertEqual(self.call("get", "me/", key=raw_key).status_code, 200)
        self.api.force_login(self.alice)
        self.assertEqual(self.api.delete(f"/api/public/keys/{created.json()['id']}/").status_code, 204)
        self.api.logout()
        self.assertEqual(self.call("get", "me/", key=raw_key).status_code, 401)

    def test_cannot_revoke_someone_elses_key(self):
        self.api.force_login(self.bob)
        alice_key_id = ApiKey.objects.get(owner=self.alice).pk
        self.assertEqual(self.api.delete(f"/api/public/keys/{alice_key_id}/").status_code, 404)

    def test_name_and_active_key_limits(self):
        self.api.force_login(self.alice)
        self.assertEqual(self.api.post("/api/public/keys/", {"name": ""}, format="json").status_code, 400)
        for index in range(4):
            self.assertEqual(self.api.post("/api/public/keys/", {"name": f"k{index}"}, format="json").status_code, 201)
        self.assertEqual(self.api.post("/api/public/keys/", {"name": "sixth"}, format="json").status_code, 400)

    def test_visitor_cannot_manage_keys(self):
        self.assertEqual(self.api.get("/api/public/keys/").status_code, 403)

    def test_keys_are_in_the_export_without_secret(self):
        self.api.force_login(self.alice)
        export = self.api.post("/api/users/me/export/", {}, format="json").json()
        self.assertEqual(export["api_keys"][0]["name"], "script")
        self.assertNotIn("key_hash", export["api_keys"][0])
