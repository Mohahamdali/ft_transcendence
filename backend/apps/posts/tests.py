from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.friends.models import Friendship
from apps.notifications.models import Notification

from .models import Comment, Post

User = get_user_model()


class SocialPostTests(TestCase):
    def setUp(self):
        self.alice, self.bob, self.carol = (
            User.objects.create_user(username=name, email=f"{name}@example.com", password="pw")
            for name in ("alice", "bob", "carol")
        )
        self.post = Post.objects.create(author=self.alice, content="Hello")
        self.url = f"/api/posts/{self.post.pk}/"
        self.client = APIClient()
        self.client.force_authenticate(self.bob)

    def comment(self, user, **data):
        self.client.force_authenticate(user)
        return self.client.post(f"{self.url}comments/", {"content": "hi", **data}, format="json")

    def events(self, user):
        return list(Notification.objects.filter(recipient=user).values_list("event_type", flat=True))

    def test_replies_stay_one_level_deep_and_notify(self):
        root = self.comment(self.bob).data
        self.assertIsNone(root["parent"])
        reply = self.comment(self.carol, parent=root["id"]).data
        self.assertEqual(reply["parent"], root["id"])
        nested = self.comment(self.bob, parent=reply["id"]).data
        self.assertEqual(nested["parent"], root["id"])

        self.assertEqual(self.events(self.bob), ["comment_replied"])
        self.assertEqual(self.events(self.carol), ["comment_replied"])
        self.assertEqual(self.events(self.alice), ["comment_created"] * 3)
        self.assertEqual(self.client.get(self.url).data["comment_count"], 3)

    def test_post_author_gets_one_notification_when_replied_to(self):
        root = self.comment(self.alice).data
        self.comment(self.bob, parent=root["id"])
        self.assertEqual(self.events(self.alice), ["comment_replied"])

    def test_reply_parent_must_belong_to_the_post(self):
        other = Post.objects.create(author=self.alice, content="Other")
        foreign = Comment.objects.create(user=self.alice, post=other, content="x")
        for parent in (foreign.pk, 999999, "abc", [1], 10**30):
            self.assertEqual(self.comment(self.bob, parent=parent).status_code, 400, parent)
        self.assertEqual(self.post.comments.count(), 0)

    def test_deleting_a_comment_deletes_its_replies(self):
        root = self.comment(self.bob).data
        self.comment(self.carol, parent=root["id"])
        self.client.force_authenticate(self.bob)
        self.assertEqual(self.client.delete(f"{self.url}comments/{root['id']}/").status_code, 204)
        self.assertEqual(self.post.comments.count(), 0)

    def test_comment_like_is_idempotent(self):
        root = self.comment(self.alice).data
        like_url = f"{self.url}comments/{root['id']}/like/"
        self.client.force_authenticate(self.bob)
        for _ in range(2):
            self.assertEqual(self.client.post(like_url).data, {"is_liked": True, "like_count": 1})
        self.assertEqual(self.events(self.alice), ["comment_liked"])
        listed = self.client.get(f"{self.url}comments/").data[0]
        self.assertTrue(listed["is_liked"])
        self.assertEqual(listed["like_count"], 1)
        self.assertEqual(self.client.delete(like_url).data, {"is_liked": False, "like_count": 0})

    def test_feed_filters(self):
        Friendship.objects.create(sender=self.alice, receiver=self.bob, status="accepted")
        stranger = Post.objects.create(author=self.carol, content="Stranger")
        mine = Post.objects.create(author=self.bob, content="Mine")

        def ids(feed):
            return [p["id"] for p in self.client.get(f"/api/posts/?feed={feed}").data["results"]]

        self.assertEqual(ids("all"), [mine.pk, stranger.pk, self.post.pk])
        self.assertEqual(ids("friends"), [mine.pk, self.post.pk])
        self.assertEqual(ids("saved"), [])
        self.assertEqual(self.client.get("/api/posts/?feed=nope").status_code, 400)

    def test_saved_posts_are_private_and_ordered_by_save_time(self):
        newer = Post.objects.create(author=self.carol, content="Newer")
        self.client.force_authenticate(self.carol)
        self.client.post(f"{self.url}save/")
        self.client.force_authenticate(self.bob)
        self.client.post(f"/api/posts/{newer.pk}/save/")
        self.client.post(f"{self.url}save/")
        self.client.post(f"{self.url}save/")
        saved = self.client.get("/api/posts/?feed=saved").data["results"]
        self.assertEqual([p["id"] for p in saved], [self.post.pk, newer.pk])
        self.assertTrue(saved[0]["is_saved"])
        self.client.delete(f"{self.url}save/")
        self.assertEqual(self.client.get("/api/posts/?feed=saved").data["count"], 1)
        self.client.force_authenticate(self.alice)
        self.assertFalse(self.client.get(self.url).data["is_saved"])
