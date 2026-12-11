import io
from PIL import Image
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from .models import Profile

User = get_user_model()


def _make_image_bytes(fmt="PNG", size=(20, 20), color=(47, 94, 240)):
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format=fmt)
    return buf.getvalue()


class ProfileImageTests(APITestCase):
    def setUp(self):
        self.alice = User.objects.create_user(
            username="alice",
            email="alice@example.test",
            password="test-password-123",
        )
        self.bob = User.objects.create_user(
            username="bob",
            email="bob@example.test",
            password="test-password-123",
        )

    def test_upload_replace_and_remove_cover_without_affecting_avatar(self):
        self.client.force_authenticate(self.alice)

        avatar_file = SimpleUploadedFile(
            "avatar.png", _make_image_bytes(), content_type="image/png"
        )
        res = self.client.patch("/api/profile/me/", {"avatar": avatar_file}, format="multipart")
        self.assertEqual(res.status_code, 200)
        avatar_name = Profile.objects.get(user=self.alice).avatar.name
        self.assertTrue(avatar_name)

        cover_file_1 = SimpleUploadedFile(
            "cover1.png", _make_image_bytes(size=(60, 20)), content_type="image/png"
        )
        res = self.client.patch("/api/profile/me/", {"cover": cover_file_1}, format="multipart")
        self.assertEqual(res.status_code, 200)
        profile = Profile.objects.get(user=self.alice)
        first_cover_name = profile.cover.name
        self.assertTrue(first_cover_name)
        self.assertEqual(profile.avatar.name, avatar_name)

        cover_file_2 = SimpleUploadedFile(
            "cover2.jpg", _make_image_bytes(fmt="JPEG", size=(60, 20)), content_type="image/jpeg"
        )
        res = self.client.patch("/api/profile/me/", {"cover": cover_file_2}, format="multipart")
        self.assertEqual(res.status_code, 200)
        profile.refresh_from_db()
        second_cover_name = profile.cover.name
        self.assertNotEqual(first_cover_name, second_cover_name)
        self.assertFalse(profile.cover.storage.exists(first_cover_name))
        self.assertEqual(profile.avatar.name, avatar_name)

        res = self.client.patch("/api/profile/me/", {"cover": None}, format="json")
        self.assertEqual(res.status_code, 200)
        profile.refresh_from_db()
        self.assertFalse(profile.cover)
        self.assertFalse(profile.cover.storage.exists(second_cover_name))
        self.assertEqual(profile.avatar.name, avatar_name)

        # Cleanup remaining test avatar
        profile.avatar.delete(save=True)

    def test_remove_avatar_clears_storage(self):
        self.client.force_authenticate(self.alice)
        avatar_file = SimpleUploadedFile(
            "avatar.png", _make_image_bytes(), content_type="image/png"
        )
        self.client.patch("/api/profile/me/", {"avatar": avatar_file}, format="multipart")
        profile = Profile.objects.get(user=self.alice)
        old_name = profile.avatar.name

        res = self.client.patch("/api/profile/me/", {"avatar": None}, format="json")
        self.assertEqual(res.status_code, 200)
        profile.refresh_from_db()
        self.assertFalse(profile.avatar)
        self.assertFalse(profile.avatar.storage.exists(old_name))

    def test_invalid_file_rejected(self):
        self.client.force_authenticate(self.alice)
        bad_file = SimpleUploadedFile("bad.txt", b"not an image", content_type="text/plain")
        res = self.client.patch("/api/profile/me/", {"cover": bad_file}, format="multipart")
        self.assertEqual(res.status_code, 400)

    def test_cannot_modify_other_users_profile(self):
        self.client.force_authenticate(self.bob)
        res = self.client.patch(
            f"/api/profile/users/{self.alice.pk}/",
            {"location": "Hacked"},
            format="json",
        )
        self.assertEqual(res.status_code, 405)


class BirthDateValidationTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="birthday", email="birthday@example.test", password="test-password-123"
        )
        self.client.force_authenticate(self.user)

    def patch_date(self, value):
        return self.client.patch("/api/profile/me/", {"date_of_birth": value}, format="multipart")

    def test_future_and_too_old_dates_are_refused(self):
        import datetime

        from django.utils import timezone

        tomorrow = timezone.localdate() + datetime.timedelta(days=1)
        for value in (tomorrow.isoformat(), "2999-01-01", "1899-12-31", "1890-01-01"):
            with self.subTest(value=value):
                response = self.patch_date(value)
                self.assertEqual(response.status_code, 400)
                self.assertIn("date_of_birth", response.json())

    def test_realistic_dates_are_saved(self):
        for value in ("1900-01-01", "1995-06-15"):
            with self.subTest(value=value):
                response = self.patch_date(value)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["date_of_birth"], value)
