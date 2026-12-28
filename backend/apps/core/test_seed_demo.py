import re
import tempfile
from io import StringIO
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings

from apps.chat.models import Conversation
from apps.groups.models import Group
from apps.marketplace.models import Listing
from apps.posts.models import Post
from demo import content

User = get_user_model()


class SeedDemoTests(TestCase):
    def test_adds_then_removes_only_the_demo(self):
        real = User.objects.create_user("real", "real@example.com", "x")
        Post.objects.create(author=real, content="mine")
        with tempfile.TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            output = StringIO()
            call_command("seed_demo", stdout=output)
            email, password = re.search(r"(\S+@demo\.connecta\.test)  (\S+)", output.getvalue()).groups()
            self.assertTrue(User.objects.get(email=email).check_password(password))
            self.assertEqual(Listing.objects.count(), len(content.LISTINGS))
            self.assertEqual(Post.objects.count(), len(content.POSTS) + 1)
            self.assertFalse(real.notifications.exists())
            with self.assertRaises(CommandError):
                call_command("seed_demo", stdout=StringIO())

            with self.captureOnCommitCallbacks(execute=True):
                call_command("seed_demo", "--remove", stdout=StringIO())
            self.assertEqual(list(User.objects.all()), [real])
            self.assertEqual(Post.objects.get().content, "mine")
            for model in (Listing, Group, Conversation):
                self.assertFalse(model.objects.exists(), model)
            self.assertEqual([path for path in Path(media).rglob("*") if path.is_file()], [])
