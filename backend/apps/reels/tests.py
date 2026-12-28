import json
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.chat.models import ChatBlock
from apps.notifications.models import Notification
from apps.users.models import UserSettings
from apps.users.views.gdpr import _user_data, erase_user

from .models import Reel, ReelComment

User = get_user_model()
URL = "/api/reels/"
MP4 = b"\x00\x00\x00\x20ftypisom" + b"\x00" * 80
WEBM = b"\x1a\x45\xdf\xa3\x01\x00\x00\x00\x00\x00\x00\x1f\x42\x82\x84webm" + b"\x00" * 60


def video(content=MP4, name="v.mp4"):
    return SimpleUploadedFile(name, content, content_type="video/mp4")


@override_settings(CHANNEL_LAYERS={"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}})
class ReelTests(TestCase):
    def setUp(self):
        cache.clear()
        self.author, self.viewer = (
            User.objects.create_user(username=n, email=f"{n}@example.com", password="x") for n in ("author", "viewer")
        )

    def as_(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    def create(self, **extra):
        response = self.as_(self.author).post(URL, {"video": video(), "caption": "Hi", **extra}, format="multipart")
        if response.status_code == 201:
            stored = Reel.objects.get(pk=response.data["id"]).video
            self.addCleanup(stored.storage.delete, stored.name)
        return response

    def test_login_is_required(self):
        self.assertEqual(APIClient().get(URL).status_code, 403)

    def test_upload_checks_the_content(self):
        self.assertEqual(self.create().status_code, 201)
        webm = self.create(video=video(WEBM, "x.mp4"))
        self.assertTrue(webm.data["video"].endswith(".webm"))
        heic = b"\x00\x00\x00\x20ftypheic" + b"\x00" * 80
        for bad in ({"video": video(b"<script>")}, {"video": video(heic)}, {"video": ""}, {"caption": "x" * 301}):
            self.assertEqual(self.create(**bad).status_code, 400, bad)
        self.assertEqual(Reel.objects.count(), 2)

    def test_size_limit(self):
        with patch("apps.reels.views.MAX_VIDEO_BYTES", 10):
            self.assertEqual(self.create().status_code, 400)

    def test_feed_pages_do_not_overlap(self):
        for number in range(8):
            Reel.objects.create(author=self.author, video="reels/x.mp4", caption=str(number))
        client = self.as_(self.viewer)
        first = client.get(URL).data
        second = client.get(f"{URL}?before={first['next']}").data
        captions = [reel["caption"] for reel in first["results"] + second["results"]]
        self.assertEqual(captions, [str(n) for n in range(7, -1, -1)])
        self.assertIsNone(second["next"])
        self.assertEqual(client.get(f"{URL}?author={self.viewer.pk}").data["results"], [])
        self.assertEqual(client.get(f"{URL}?before=abc").status_code, 400)

    def test_likes_views_and_counts(self):
        pk = self.create().data["id"]
        viewer = self.as_(self.viewer)
        for _ in range(2):
            self.assertEqual(viewer.post(f"{URL}{pk}/like/").data, {"liked": True, "likes_count": 1})
            self.assertEqual(viewer.post(f"{URL}{pk}/view/").data, {"views_count": 1})
        self.as_(self.author).post(f"{URL}{pk}/view/")
        for _ in range(3):
            viewer.post(f"{URL}{pk}/comments/", {"content": "ha"})
        reel = viewer.get(f"{URL}{pk}/").data
        counts = (reel["likes_count"], reel["comments_count"], reel["views_count"], reel["liked"])
        self.assertEqual(counts, (1, 3, 2, True))
        self.assertFalse(self.as_(self.author).get(f"{URL}{pk}/").data["liked"])
        self.assertEqual(viewer.delete(f"{URL}{pk}/like/").data, {"liked": False, "likes_count": 0})
        viewer.post(f"{URL}{pk}/like/")
        self.assertEqual(Notification.objects.filter(recipient=self.author, event_type="reel_liked").count(), 1)

    def test_notifications_follow_the_settings(self):
        pk = self.create().data["id"]
        UserSettings.objects.create(user=self.author, notify_reactions=False)
        self.as_(self.viewer).post(f"{URL}{pk}/like/")
        self.as_(self.viewer).post(f"{URL}{pk}/comments/", {"content": "ha"})
        self.as_(self.author).post(f"{URL}{pk}/comments/", {"content": "mine"})
        found = Notification.objects.filter(recipient=self.author)
        self.assertEqual([(n.event_type, n.target_url) for n in found], [("reel_commented", f"/reels/{pk}")])

    def test_comments(self):
        pk = self.create().data["id"]
        comments = f"{URL}{pk}/comments/"
        self.assertEqual(self.as_(self.viewer).post(comments, {"content": "  "}).status_code, 400)
        first = self.as_(self.viewer).post(comments, {"content": "one"}).data["id"]
        own = self.as_(self.author).post(comments, {"content": "two"}).data["id"]
        self.assertEqual([c["content"] for c in self.as_(self.viewer).get(comments).data["results"]], ["two", "one"])
        self.assertEqual(self.as_(self.viewer).delete(f"{URL}comments/{own}/").status_code, 403)
        # The author of a reel may remove what others wrote under it.
        self.assertEqual(self.as_(self.author).delete(f"{URL}comments/{first}/").status_code, 204)

    def test_a_block_hides_reels(self):
        pk = self.create().data["id"]
        ChatBlock.objects.create(blocker=self.author, blocked=self.viewer)
        viewer = self.as_(self.viewer)
        self.assertEqual(viewer.get(URL).data["results"], [])
        for response in (
            viewer.get(f"{URL}{pk}/"), viewer.post(f"{URL}{pk}/like/"), viewer.post(f"{URL}{pk}/view/"),
            viewer.post(f"{URL}{pk}/comments/", {"content": "x"}),
        ):
            self.assertEqual(response.status_code, 404)

    def test_only_the_author_deletes_and_the_file_goes(self):
        pk = self.create().data["id"]
        stored = Reel.objects.get(pk=pk).video
        self.assertEqual(self.as_(self.viewer).delete(f"{URL}{pk}/").status_code, 403)
        self.assertEqual(self.as_(self.author).delete(f"{URL}{pk}/").status_code, 204)
        self.assertFalse(stored.storage.exists(stored.name))

    def test_export_and_account_deletion(self):
        pk = self.create().data["id"]
        stored = Reel.objects.get(pk=pk).video
        self.as_(self.viewer).post(f"{URL}{pk}/comments/", {"content": "ha"})
        self.as_(self.viewer).post(f"{URL}{pk}/like/")
        exported = json.loads(json.dumps(_user_data(self.viewer), default=str))
        self.assertEqual(exported["reel_comments"][0]["content"], "ha")
        self.assertEqual(exported["reel_likes"][0]["reel_id"], pk)
        self.assertEqual(_user_data(self.author)["reels"][0]["caption"], "Hi")
        erase_user(self.author)
        self.assertFalse(stored.storage.exists(stored.name))
        self.assertFalse(ReelComment.objects.exists())
