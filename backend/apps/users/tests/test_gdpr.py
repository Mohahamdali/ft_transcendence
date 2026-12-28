import json
import tempfile
from datetime import date
from unittest import mock

import pyotp
from django.core import mail
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings

from apps.calls.models import Call
from apps.chat.models import Conversation, Message
from apps.friends.models import Friendship
from apps.groups.models import Group, Membership
from apps.marketplace.models import Listing
from apps.posts.models import Comment, Like, Post, PostAttachment
from apps.profiles.models import Profile

from .helpers import DELETE_URL, EXPORT_URL, PASSWORD, User, UsersTestCase, make_user


class ExportTests(UsersTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user(totp_secret=pyotp.random_base32())
        self.friend = make_user(username="bob", email="bob@example.com")

    def export(self):
        response = self.post(EXPORT_URL)
        self.assertEqual(response.status_code, 200)
        return response.content.decode()

    def test_export_requires_login(self):
        self.assertEqual(self.post(EXPORT_URL).status_code, 403)

    def test_export_contains_account_but_no_secrets(self):
        self.client.force_login(self.user)
        content = self.export()
        data = json.loads(content)
        self.assertEqual(data["account"]["email"], "alice@example.com")
        self.assertNotIn(self.user.password, content)
        self.assertNotIn("totp_secret", content)
        self.assertNotIn(self.user.totp_secret, content)
        self.assertNotIn("totp_last_step", content)

    def test_export_contains_everything_stored_about_the_user(self):
        Profile.objects.update_or_create(
            user=self.user,
            defaults={"date_of_birth": date(2000, 1, 2), "location": "Rabat", "avatar": "avatars/a.png"},
        )
        post = Post.objects.create(author=self.user, content="hello world")
        other_post = Post.objects.create(author=self.friend, content="bob post")
        Comment.objects.create(user=self.user, post=other_post, content="nice post")
        Like.objects.create(user=self.user, post=other_post, reaction="haha")
        Friendship.objects.create(sender=self.friend, receiver=self.user, status="accepted")
        conversation = Conversation.objects.create(name="alice-bob")
        conversation.participants.add(self.user, self.friend)
        Message.objects.create(conversation=conversation, sender=self.user, content="hi bob")
        Message.objects.create(conversation=conversation, sender=self.friend, content="secret of bob")

        self.client.force_login(self.user)
        content = self.export()
        data = json.loads(content)

        self.assertEqual(data["profile"]["date_of_birth"], "2000-01-02")
        self.assertEqual(data["profile"]["location"], "Rabat")
        self.assertEqual(data["profile"]["avatar"], "avatars/a.png")
        self.assertEqual([p["id"] for p in data["posts"]], [post.id])
        self.assertEqual(data["comments"][0]["content"], "nice post")
        self.assertEqual(data["reactions"][0]["reaction"], "haha")
        self.assertEqual(data["friendships"][0]["with"], "bob")
        self.assertEqual(data["friendships"][0]["status"], "accepted")
        self.assertEqual(data["friendships"][0]["direction"], "received")
        self.assertEqual(data["chat_conversations"][0]["name"], "alice-bob")
        self.assertEqual([m["content"] for m in data["chat_messages_sent"]], ["hi bob"])
        self.assertNotIn("secret of bob", content)
        self.assertNotIn(self.friend.password, content)

    def test_export_sends_email(self):
        self.client.force_login(self.user)
        self.export()
        self.assertEqual(len(mail.outbox), 1)

    def test_export_works_when_email_fails(self):
        self.client.force_login(self.user)
        with mock.patch("apps.users.views.gdpr.send_data_export_email", side_effect=OSError):
            self.export()


class DeleteTests(UsersTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user()
        self.client.force_login(self.user)

    def test_wrong_password_keeps_account(self):
        response = self.post(DELETE_URL, {"password": "Not-The-Password-9"})
        self.assertEqual(response.status_code, 400)
        self.assertTrue(User.objects.filter(pk=self.user.pk).exists())

    def test_right_password_deletes_account(self):
        response = self.post(DELETE_URL, {"password": PASSWORD})
        self.assertEqual(response.status_code, 200)
        self.assertFalse(User.objects.filter(pk=self.user.pk).exists())
        self.assertEqual(len(mail.outbox), 1)

    def test_delete_works_when_email_fails(self):
        with mock.patch("apps.users.views.gdpr.send_account_deleted_email", side_effect=OSError):
            response = self.post(DELETE_URL, {"password": PASSWORD})
        self.assertEqual(response.status_code, 200)
        self.assertFalse(User.objects.filter(pk=self.user.pk).exists())

    def test_42_user_confirms_with_username(self):
        self.user.set_unusable_password()
        self.user.save()
        self.client.force_login(self.user)

        response = self.post(DELETE_URL, {"password": PASSWORD})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["error"], "Type your username to confirm")

        response = self.post(DELETE_URL, {"confirm": "alice"})
        self.assertEqual(response.status_code, 200)
        self.assertFalse(User.objects.filter(pk=self.user.pk).exists())


@override_settings(MEDIA_ROOT=tempfile.mkdtemp())
class DeleteFilesTests(UsersTestCase):
    def attach(self, author, name):
        post = Post.objects.create(author=author, content="with file")
        return PostAttachment.objects.create(
            post=post,
            file=SimpleUploadedFile(name, b"data", content_type="text/plain"),
            file_name=name,
            file_type="text/plain",
            file_size=4,
        ).file.name

    def test_delete_removes_the_users_uploaded_files_only(self):
        user = make_user()
        other = make_user(username="bob", email="bob@example.com")
        profile, _ = Profile.objects.get_or_create(user=user)
        profile.avatar = SimpleUploadedFile("a.png", b"avatar", content_type="image/png")
        profile.cover = SimpleUploadedFile("c.png", b"cover", content_type="image/png")
        profile.save()
        mine = [profile.avatar.name, profile.cover.name, self.attach(user, "mine.txt")]
        theirs = self.attach(other, "theirs.txt")
        for name in mine + [theirs]:
            self.assertTrue(default_storage.exists(name))

        self.client.force_login(user)
        self.assertEqual(self.post(DELETE_URL, {"password": PASSWORD}).status_code, 200)

        for name in mine:
            self.assertFalse(default_storage.exists(name))
        self.assertTrue(default_storage.exists(theirs))

    def test_wrong_password_keeps_files(self):
        user = make_user()
        name = self.attach(user, "keep.txt")
        self.client.force_login(user)
        self.assertEqual(self.post(DELETE_URL, {"password": "Not-The-Password-9"}).status_code, 400)
        self.assertTrue(default_storage.exists(name))


class DeleteConversationsTests(UsersTestCase):
    def setUp(self):
        super().setUp()
        self.alice = make_user()
        self.bob = make_user(username="bob", email="bob@example.com")
        self.conversation = Conversation.objects.create(name=f"dm_{self.alice.pk}_{self.bob.pk}")
        self.conversation.participants.add(self.alice, self.bob)
        Message.objects.create(conversation=self.conversation, sender=self.alice, content="hi")

    def delete_account(self, user):
        self.client.force_login(user)
        response = self.post(DELETE_URL, {"password": PASSWORD})
        self.assertEqual(response.status_code, 200)

    def test_conversation_stays_while_one_participant_remains(self):
        self.delete_account(self.alice)
        self.assertTrue(Conversation.objects.filter(pk=self.conversation.pk).exists())
        self.assertEqual(list(self.conversation.participants.all()), [self.bob])

    def test_last_participant_deleting_removes_the_conversation(self):
        self.delete_account(self.alice)
        self.delete_account(self.bob)
        self.assertFalse(Conversation.objects.filter(pk=self.conversation.pk).exists())
        self.assertFalse(Message.objects.filter(conversation_id=self.conversation.pk).exists())

    def test_other_empty_conversations_are_not_touched(self):
        other = Conversation.objects.create(name="dm_998_999")
        self.delete_account(self.alice)
        self.delete_account(self.bob)
        self.assertTrue(Conversation.objects.filter(pk=other.pk).exists())


class NewFeatureDataTests(UsersTestCase):
    def setUp(self):
        super().setUp()
        self.user = make_user()
        self.friend = make_user(username="bob", email="bob@example.com")
        self.group = Group.objects.create(name="Climbers")
        Membership.objects.create(group=self.group, user=self.user, role="owner")
        Membership.objects.create(group=self.group, user=self.friend)
        self.room = Conversation.objects.create(name="grp_" + "a" * 32, title="Team", is_group=True, owner=self.user)
        self.room.participants.add(self.user, self.friend)
        Listing.objects.create(seller=self.user, title="Old bike", price=10)
        Call.objects.create(caller=self.user, callee=self.friend)
        self.client.force_login(self.user)

    def test_export_includes_groups_listings_calls_and_sessions(self):
        data = json.loads(self.post(EXPORT_URL).content.decode())
        self.assertEqual(data["groups"][0]["group"], "Climbers")
        self.assertEqual(data["marketplace_listings"][0]["title"], "Old bike")
        self.assertEqual(data["calls"][0]["callee"], "bob")
        self.assertEqual(len(data["sessions"]), 1)
        self.assertNotIn("session_key", data["sessions"][0])
        self.assertIn("call_privacy", data["settings"])

    def test_deleting_the_account_hands_groups_over(self):
        self.assertEqual(self.post(DELETE_URL, {"password": PASSWORD}).status_code, 200)
        self.assertEqual(self.group.memberships.get().role, "owner")
        self.room.refresh_from_db()
        self.assertEqual(self.room.owner, self.friend)
        self.assertFalse(Listing.objects.exists())
