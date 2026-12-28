from django.conf import settings
from django.db import models


class Listing(models.Model):
    class Category(models.TextChoices):
        ELECTRONICS = "electronics", "Electronics"
        VEHICLES = "vehicles", "Vehicles"
        HOME = "home", "Home"
        CLOTHING = "clothing", "Clothing"
        SPORTS = "sports", "Sports"
        BOOKS = "books", "Books"
        SERVICES = "services", "Services"
        OTHER = "other", "Other"

    class Condition(models.TextChoices):
        NEW = "new", "New"
        GOOD = "good", "Good"
        USED = "used", "Used"

    class Currency(models.TextChoices):
        EUR = "EUR", "EUR"
        MAD = "MAD", "MAD"
        USD = "USD", "USD"

    seller = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="listings")
    title = models.CharField(max_length=100)
    description = models.TextField(max_length=3000, blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=3, choices=Currency.choices, default=Currency.EUR)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.OTHER)
    condition = models.CharField(max_length=10, choices=Condition.choices, default=Condition.GOOD)
    location = models.CharField(max_length=100, blank=True)
    is_sold = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [models.Index(fields=["is_sold", "-created_at"], name="listing_sold_date_idx")]

    def __str__(self):
        return self.title


class ListingImage(models.Model):
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to="marketplace/")

    class Meta:
        ordering = ["pk"]
