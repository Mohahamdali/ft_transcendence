import io
import json
import tempfile
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError

from PIL import Image
from django.contrib.auth import get_user_model
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.test import Client, TransactionTestCase
from rest_framework.test import APIClient, APITestCase

from apps.profiles.models import Profile
from .models import Like, Post, PostAttachment

User = get_user_model()


def png_bytes():
    image = Image.new("RGB", (2, 2), "blue")
    output = io.BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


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
                (b"origin", b"https://localhost:8443"),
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


@override_settings(MEDIA_ROOT=tempfile.mkdtemp())
class AttachmentTypeTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="uploader", email="uploader@example.com", password="pass12345")
        self.client.force_authenticate(self.user)

    def upload(self, name, content_type):
        return self.client.post(
            "/api/posts/",
            {"content": "file", "attachments": SimpleUploadedFile(name, png_bytes(), content_type=content_type)},
            format="multipart",
        )

    def test_html_file_declared_as_image_is_rejected(self):
        response = self.upload("page.html", "image/png")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(PostAttachment.objects.exists())

    def test_image_with_matching_extension_is_accepted(self):
        response = self.upload("photo.PNG", "image/png")
        self.assertEqual(response.status_code, 201)

    def test_mislabeled_file_contents_are_rejected(self):
        response = self.client.post(
            "/api/posts/",
            {
                "content": "file",
                "attachments": SimpleUploadedFile(
                    "photo.png", b"<html>not an image</html>", content_type="image/png"
                ),
            },
            format="multipart",
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(PostAttachment.objects.exists())

    def test_pdf_with_a_pdf_header_is_accepted(self):
        response = self.client.post(
            "/api/posts/",
            {
                "content": "file",
                "attachments": SimpleUploadedFile(
                    "document.pdf", b"%PDF-1.4\n", content_type="application/pdf"
                ),
            },
            format="multipart",
        )
        self.assertEqual(response.status_code, 201)

    def test_deleting_a_post_removes_its_files(self):
        response = self.upload("photo.png", "image/png")
        name = PostAttachment.objects.get().file.name
        self.assertTrue(default_storage.exists(name))
        self.assertEqual(self.client.delete(f"/api/posts/{response.data['id']}/").status_code, 204)
        self.assertFalse(default_storage.exists(name))


class DeleteOneAttachmentTests(APITestCase):
    def setUp(self):
        import tempfile

        self.media_dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.media_dir.cleanup)
        self.settings_override = override_settings(MEDIA_ROOT=self.media_dir.name)
        self.settings_override.enable()
        self.addCleanup(self.settings_override.disable)
        self.author = User.objects.create_user(
            username="author1", email="author1@example.test", password="test-password-123"
        )
        self.other = User.objects.create_user(
            username="other1", email="other1@example.test", password="test-password-123"
        )

    def make_post(self, content, count):
        from django.core.files.uploadedfile import SimpleUploadedFile

        post = Post.objects.create(author=self.author, content=content)
        attachments = [
            PostAttachment.objects.create(
                post=post,
                file=SimpleUploadedFile(f"f{index}.png", b"png", content_type="image/png"),
                file_name=f"f{index}.png",
                file_type="image/png",
                file_size=3,
            )
            for index in range(count)
        ]
        return post, attachments

    def test_author_removes_one_attachment_and_its_file(self):
        from django.core.files.storage import default_storage

        post, (first, second) = self.make_post("two files", 2)
        name = first.file.name
        self.assertTrue(default_storage.exists(name))
        self.client.force_authenticate(self.author)
        response = self.client.delete(f"/api/posts/{post.pk}/attachments/{first.pk}/")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(default_storage.exists(name))
        self.assertEqual(list(post.attachments.values_list("pk", flat=True)), [second.pk])

    def test_other_user_cannot_remove_an_attachment(self):
        post, (attachment,) = self.make_post("one file", 1)
        self.client.force_authenticate(self.other)
        response = self.client.delete(f"/api/posts/{post.pk}/attachments/{attachment.pk}/")
        self.assertEqual(response.status_code, 403)
        self.assertTrue(PostAttachment.objects.filter(pk=attachment.pk).exists())

    def test_attachment_of_another_post_is_not_found(self):
        post, _ = self.make_post("first", 1)
        _, (foreign,) = self.make_post("second", 1)
        self.client.force_authenticate(self.author)
        response = self.client.delete(f"/api/posts/{post.pk}/attachments/{foreign.pk}/")
        self.assertEqual(response.status_code, 404)

    def test_last_attachment_of_a_post_without_text_is_kept(self):
        post, (attachment,) = self.make_post("", 1)
        self.client.force_authenticate(self.author)
        response = self.client.delete(f"/api/posts/{post.pk}/attachments/{attachment.pk}/")
        self.assertEqual(response.status_code, 400)
        self.assertTrue(PostAttachment.objects.filter(pk=attachment.pk).exists())


class UserResourceAuthorizationTests(APITestCase):
    def setUp(self):
        self.author = User.objects.create_user(
            username="resource_author",
            email="resource_author@example.test",
            password="test-password-123",
        )
        self.other = User.objects.create_user(
            username="resource_other",
            email="resource_other@example.test",
            password="test-password-123",
        )
        self.post = Post.objects.create(author=self.author, content="Keep this post")
        self.comment = self.post.comments.create(
            user=self.author, content="Keep this comment"
        )

    def test_another_user_cannot_edit_or_delete_post_or_comment(self):
        self.client.force_authenticate(self.other)

        post_edit = self.client.patch(
            f"/api/posts/{self.post.pk}/", {"content": "Tampered"}, format="json"
        )
        post_delete = self.client.delete(f"/api/posts/{self.post.pk}/")
        comment_delete = self.client.delete(
            f"/api/posts/{self.post.pk}/comments/{self.comment.pk}/"
        )

        self.assertEqual(post_edit.status_code, 403)
        self.assertEqual(post_delete.status_code, 403)
        self.assertEqual(comment_delete.status_code, 403)
        self.post.refresh_from_db()
        self.assertEqual(self.post.content, "Keep this post")
        self.assertTrue(Post.objects.filter(pk=self.post.pk).exists())
        self.assertTrue(self.post.comments.filter(pk=self.comment.pk).exists())


class PostNotificationLinkTests(APITestCase):
    """Notifications about a post must open that post, like on Facebook."""

    def setUp(self):
        self.author = User.objects.create_user(
            username="author", email="author@example.com", password="test-password"
        )
        self.friend = User.objects.create_user(
            username="friend", email="friend@example.com", password="test-password"
        )
        self.post = Post.objects.create(author=self.author, content="My post")
        self.client.force_authenticate(user=self.friend)

    def latest_link_for_author(self):
        from apps.notifications.models import Notification

        return Notification.objects.filter(recipient=self.author).latest("id").target_url

    def test_reaction_notification_links_to_the_post(self):
        self.client.post(
            reverse("post-like-toggle", args=[self.post.pk]),
            {"reaction": Like.Reaction.LIKED},
            format="json",
        )
        self.assertEqual(self.latest_link_for_author(), f"/posts/{self.post.pk}")

    def test_comment_notification_links_to_the_post(self):
        self.client.post(
            reverse("post-comments", args=[self.post.pk]),
            {"content": "Nice!"},
            format="json",
        )
        self.assertEqual(self.latest_link_for_author(), f"/posts/{self.post.pk}")


class PostTranslationTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="translator", email="translator@example.com", password="test-password"
        )
        self.post = Post.objects.create(author=self.user, content="salut")
        self.client.force_authenticate(user=self.user)

    @patch("urllib.request.urlopen")
    def test_google_rate_limit_falls_back_to_another_translation_provider(self, urlopen):
        fallback_response = MagicMock()
        fallback_response.__enter__.return_value = fallback_response
        fallback_response.read.return_value = json.dumps(
            {
                "responseStatus": 200,
                "responseData": {
                    "translatedText": "Hi",
                    "detectedLanguage": "fr",
                },
            }
        ).encode("utf-8")
        urlopen.side_effect = [
            HTTPError("https://translate.googleapis.com", 429, "Too Many Requests", {}, None),
            fallback_response,
        ]

        response = self.client.post(
            reverse("post-translate", args=[self.post.pk]),
            {"target_lang": "en"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["translated_text"], "Hi")
        self.assertEqual(response.data["source_lang"], "fr")
        self.assertEqual(urlopen.call_count, 2)


class CommentAvatarTests(APITestCase):
    def setUp(self):
        self.media_dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.media_dir.cleanup)
        self.settings_override = override_settings(MEDIA_ROOT=self.media_dir.name)
        self.settings_override.enable()
        self.addCleanup(self.settings_override.disable)
        self.user = User.objects.create_user(
            username="commenter", email="commenter@example.com", password="test-password"
        )
        self.profile = Profile.objects.create(user=self.user)
        self.profile.avatar.save(
            "avatar.png",
            SimpleUploadedFile("avatar.png", png_bytes(), content_type="image/png"),
        )
        self.post = Post.objects.create(author=self.user, content="A post")
        self.client.force_authenticate(user=self.user)

    def test_new_comment_response_includes_commenter_avatar(self):
        response = self.client.post(
            reverse("post-comments", args=[self.post.pk]),
            {"content": "A comment"},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["user_avatar"], f"http://testserver{self.profile.avatar.url}")
