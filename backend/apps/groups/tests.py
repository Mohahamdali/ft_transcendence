from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from apps.notifications.models import Notification
from apps.posts.models import Post, PostAttachment

from .models import Group, Membership

User = get_user_model()
URL = "/api/groups/"


class GroupTests(TestCase):
    def setUp(self):
        cache.clear()
        self.owner, self.member, self.outsider = (
            User.objects.create_user(username=n, email=f"{n}@example.com", password="x")
            for n in ("owner", "member", "outsider")
        )

    def as_(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    def make(self, privacy="private"):
        response = self.as_(self.owner).post(URL, {"name": "Climbers", "privacy": privacy}, format="json")
        self.assertEqual((response.status_code, response.data["my_role"], response.data["member_count"]), (201, "owner", 1))
        group = Group.objects.get()
        Membership.objects.create(group=group, user=self.member)
        return group

    def test_private_group_needs_approval(self):
        group = self.make()
        url = f"{URL}{group.pk}/"
        self.assertEqual(self.as_(self.outsider).post(f"{url}membership/").data["my_role"], "pending")
        self.assertEqual(self.as_(self.outsider).get(f"{url}members/").status_code, 403)
        self.assertTrue(Notification.objects.filter(recipient=self.owner, event_type="group_join_request").exists())
        approve = f"{url}members/{self.outsider.pk}/"
        self.assertEqual(self.as_(self.outsider).patch(approve, {"role": "member"}, format="json").status_code, 403)
        self.assertEqual(self.as_(self.member).patch(approve, {"role": "member"}, format="json").status_code, 403)
        self.assertEqual(self.as_(self.owner).patch(approve, {"role": "member"}, format="json").status_code, 200)
        self.assertEqual(self.as_(self.outsider).get(f"{url}members/").status_code, 200)

    def test_private_posts_are_hidden_everywhere(self):
        group = self.make()
        self.assertEqual(
            self.as_(self.outsider).post("/api/posts/", {"content": "x", "group": group.pk}).status_code, 403
        )
        created = self.as_(self.member).post("/api/posts/", {"content": "zebra secret", "group": group.pk})
        self.assertEqual(created.status_code, 201)
        pk = created.data["id"]
        attachment = PostAttachment.objects.create(
            post_id=pk, file=SimpleUploadedFile("a.png", b"hi"), file_name="a.png", file_type="image/png", file_size=2
        )
        self.addCleanup(attachment.file.storage.delete, attachment.file.name)

        outsider, member = self.as_(self.outsider), self.as_(self.member)
        for url in ("/api/posts/", f"/api/posts/?author={self.member.pk}", f"/api/posts/?group={group.pk}"):
            self.assertNotIn("zebra", str(outsider.get(url).data), url)
            self.assertIn("zebra", str(member.get(url).data), url)
        for method, url in (
            ("get", f"/api/posts/{pk}/"), ("post", f"/api/posts/{pk}/like/"), ("get", f"/api/posts/{pk}/comments/"),
            ("post", f"/api/posts/{pk}/comments/"), ("post", f"/api/posts/{pk}/save/"),
        ):
            self.assertEqual(getattr(outsider, method)(url, {"content": "x"}).status_code, 404, url)
        self.assertNotIn("secret", str(outsider.get("/api/search/?q=zebra").data))
        self.assertIn("secret", str(member.get("/api/search/?q=zebra").data))
        for user, status in ((self.outsider, 404), (self.member, 200)):
            self.client.force_login(user)
            self.assertEqual(self.client.get(attachment.file.url).status_code, status)

    def test_public_group_posts_stay_out_of_other_feeds(self):
        group = self.make("public")
        Post.objects.create(author=self.member, group=group, content="zebra")
        outsider = self.as_(self.outsider)
        self.assertNotIn("zebra", str(outsider.get("/api/posts/").data))
        self.assertIn("zebra", str(outsider.get(f"/api/posts/?group={group.pk}").data))
        outsider.post(f"{URL}{group.pk}/membership/")
        self.assertIn("zebra", str(outsider.get("/api/posts/").data))

    def test_staff_can_remove_posts_but_not_edit_them(self):
        group = self.make()
        post = Post.objects.create(author=self.member, group=group, content="spam")
        url = f"/api/posts/{post.pk}/"
        self.assertEqual(self.as_(self.owner).patch(url, {"content": "x"}, format="json").status_code, 403)
        self.assertEqual(self.as_(self.owner).delete(url).status_code, 204)

    def test_roles_and_ownership(self):
        group = self.make()
        url = f"{URL}{group.pk}/"
        self.assertEqual(self.as_(self.member).patch(url, {"name": "Hack"}, format="json").status_code, 403)
        self.assertEqual(self.as_(self.member).delete(url).status_code, 403)
        self.assertEqual(self.as_(self.owner).patch(url, {"privacy": "public"}, format="json").status_code, 400)
        self.assertEqual(self.as_(self.owner).patch(url, {"name": "Boulder"}, format="json").status_code, 200)
        self.as_(self.owner).delete(f"{url}membership/")
        self.assertEqual(Membership.objects.get(group=group).role, "owner")
        self.as_(self.member).delete(f"{url}membership/")
        self.assertFalse(Group.objects.exists())
