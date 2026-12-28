import io

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.chat.models import ChatBlock, Message
from apps.users.models import UserSettings

from .models import Listing

User = get_user_model()
URL = "/api/marketplace/"


def photo(name="p.jpg"):
    data = io.BytesIO()
    exif = Image.Exif()
    exif[0x010E] = "secret-place"
    Image.new("RGB", (40, 30), "red").save(data, "JPEG", exif=exif)
    return SimpleUploadedFile(name, data.getvalue(), content_type="image/jpeg")


@override_settings(CHANNEL_LAYERS={"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}})
class MarketplaceTests(TestCase):
    def setUp(self):
        cache.clear()
        self.seller, self.buyer = (
            User.objects.create_user(username=n, email=f"{n}@example.com", password="x") for n in ("seller", "buyer")
        )

    def as_(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    def create(self, **extra):
        data = {"title": "Bike", "price": "120.50", "category": "sports", "images": [photo()], **extra}
        response = self.as_(self.seller).post(URL, data, format="multipart")
        for image in Listing.objects.last().images.all() if response.status_code == 201 else []:
            self.addCleanup(image.image.storage.delete, image.image.name)
        return response

    def test_create_strips_hidden_photo_data(self):
        response = self.create()
        self.assertEqual(response.status_code, 201)
        with Listing.objects.get().images.get().image.open() as stored:
            self.assertNotIn(b"secret-place", stored.read())

    def test_bad_input_is_refused(self):
        fake = SimpleUploadedFile("x.jpg", b"<script>", content_type="image/jpeg")
        for extra in (
            {"price": "-1"}, {"title": ""}, {"category": "weapons"}, {"images": [fake]},
            {"images": [photo() for _ in range(7)]},
        ):
            self.assertEqual(self.create(**extra).status_code, 400, extra)
        self.assertFalse(Listing.objects.exists())

    def test_filters_and_sold(self):
        self.create()
        self.create(title="Lamp", price="5", category="home")
        buyer = self.as_(self.buyer)
        titles = lambda query: [item["title"] for item in buyer.get(f"{URL}?{query}").data["results"]]  # noqa: E731
        self.assertEqual(titles("sort=price_low"), ["Lamp", "Bike"])
        self.assertEqual(titles("q=bik"), ["Bike"])
        self.assertEqual(titles("category=home"), ["Lamp"])
        self.assertEqual(titles("max_price=10"), ["Lamp"])
        self.assertEqual(buyer.get(f"{URL}?min_price=abc").status_code, 400)
        Listing.objects.filter(title="Lamp").update(is_sold=True)
        self.assertEqual(titles(""), ["Bike"])
        self.assertEqual(titles(f"seller={self.seller.pk}"), ["Lamp", "Bike"])

    def test_only_the_seller_changes_it(self):
        pk = self.create().data["id"]
        self.assertEqual(self.as_(self.buyer).patch(f"{URL}{pk}/", {"price": "1"}).status_code, 403)
        self.assertEqual(self.as_(self.buyer).delete(f"{URL}{pk}/").status_code, 403)
        image_id = Listing.objects.get().images.get().pk
        response = self.as_(self.seller).patch(f"{URL}{pk}/", {"is_sold": "true", "remove_images": [image_id]})
        self.assertEqual((response.status_code, response.data["is_sold"], response.data["images"]), (200, True, []))
        self.assertEqual(self.as_(self.seller).delete(f"{URL}{pk}/").status_code, 204)

    def test_contact_seller(self):
        pk = self.create().data["id"]
        UserSettings.objects.create(user=self.seller, message_privacy="nobody")
        contact = f"{URL}{pk}/contact/"
        self.assertEqual(self.as_(self.seller).post(contact, {"message": "hi"}).status_code, 400)
        self.assertEqual(self.as_(self.buyer).post(contact, {"message": " "}).status_code, 400)
        self.assertEqual(self.as_(self.buyer).post(contact, {"message": "Still for sale?"}).status_code, 201)
        self.assertIn("Still for sale?", Message.objects.get().content)
        ChatBlock.objects.create(blocker=self.seller, blocked=self.buyer)
        self.assertEqual(self.as_(self.buyer).post(contact, {"message": "hi"}).status_code, 400)
        self.assertEqual(self.as_(self.buyer).get(URL).data["results"], [])
