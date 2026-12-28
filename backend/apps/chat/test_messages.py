"""Files, replies, reactions and unsending."""
import io
import tempfile

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from .models import ChatBlock, Message
from .services import create_message, get_direct_conversation, message_payload, react, unsend


def png():
    output = io.BytesIO()
    Image.new("RGB", (20, 10), "red").save(output, "PNG")
    return output.getvalue()


class MessageFeatureTests(TestCase):
    def setUp(self):
        cache.clear()
        media = tempfile.TemporaryDirectory()
        self.addCleanup(media.cleanup)
        override = override_settings(MEDIA_ROOT=media.name)
        override.enable()
        self.addCleanup(override.disable)
        User = get_user_model()
        self.ann, self.bob, self.eve = (
            User.objects.create_user(username=name, email=f"{name}@example.com", password="pw")
            for name in ("ann", "bob", "eve")
        )
        self.room = get_direct_conversation(self.ann, self.bob.pk)

    def upload(self, name, content, user=None, **data):
        client = APIClient()
        client.force_authenticate(user or self.ann)
        file = SimpleUploadedFile(name, content)
        return client.post(f"/api/chat/messages/{self.room.name}/file/", {"file": file, **data}, format="multipart")

    def media_status(self, user, url):
        self.client.force_login(user)
        return self.client.get(url)

    def test_photo_is_private(self):
        answer = self.upload("cat.png", png(), message="look")
        self.assertEqual(answer.status_code, 201, answer.data)
        self.assertEqual((answer.data["attachment"]["kind"], answer.data["message"]), ("image", "look"))
        url = answer.data["attachment"]["url"]
        self.assertEqual(self.media_status(self.bob, url).status_code, 200)
        self.assertEqual(self.media_status(self.eve, url).status_code, 404)

    def test_document_keeps_its_name(self):
        url = self.upload("My plan.pdf", b"%PDF-1.4 x").data["attachment"]["url"]
        header = self.media_status(self.bob, url)["Content-Disposition"]
        self.assertTrue(header.startswith("attachment") and "My plan.pdf" in header)

    def test_disguised_and_unknown_files_are_refused(self):
        for name, content in (
            ("a.png", b"<script>"), ("a.pdf", b"MZ"), ("a.html", b"<b>"), ("a.exe", b"MZ"),
            ("a.svg", b"<svg/>"), ("a.txt", b"\x00\x01"), ("a.zip", b"nope"), ("noextension", b"x"),
        ):
            self.assertEqual(self.upload(name, content).status_code, 400, name)
        self.assertEqual(self.upload("big.txt", b"a" * (10 * 1024 * 1024 + 1)).status_code, 400)
        self.assertFalse(Message.objects.exists())

    def test_upload_needs_access(self):
        self.assertEqual(self.upload("a.txt", b"hi", user=self.eve).status_code, 404)
        ChatBlock.objects.create(blocker=self.bob, blocked=self.ann)
        self.assertEqual(self.upload("a.txt", b"hi").status_code, 404)

    def test_reply_stays_inside_the_conversation(self):
        first = create_message(self.room.pk, self.ann, self.bob.pk, content="hello")
        reply = create_message(self.room.pk, self.bob, self.ann.pk, content="hi", reply_to_id=first.pk)
        self.assertEqual(message_payload(reply)["reply_to"]["content"], "hello")
        other = get_direct_conversation(self.ann, self.eve.pk)
        leak = create_message(other.pk, self.eve, self.ann.pk, content="?", reply_to_id=first.pk)
        self.assertIsNone(leak.reply_to)

    def test_reactions_toggle(self):
        message = create_message(self.room.pk, self.ann, self.bob.pk, content="hello")
        self.assertEqual(react(self.room.pk, self.bob, message.pk, "👍"), [{"emoji": "👍", "username": "bob"}])
        self.assertEqual(react(self.room.pk, self.bob, message.pk, "🔥"), [{"emoji": "🔥", "username": "bob"}])
        self.assertEqual(react(self.room.pk, self.bob, message.pk, "🔥"), [])
        self.assertIsNone(react(self.room.pk, self.bob, message.pk, "text"))
        self.assertIsNone(react(self.room.pk + 1, self.bob, message.pk, "👍"))

    def test_unsend_removes_text_and_file(self):
        self.upload("a.txt", b"secret", message="secret")
        message = Message.objects.get()
        storage, name = message.attachment.storage, message.attachment.name
        self.assertFalse(unsend(self.room.pk, self.bob, message.pk))
        with self.captureOnCommitCallbacks(execute=True):
            self.assertTrue(unsend(self.room.pk, self.ann, message.pk))
        payload = message_payload(Message.objects.get())
        self.assertEqual((payload["message"], payload["attachment"], payload["deleted"]), ("", None, True))
        self.assertFalse(storage.exists(name))
