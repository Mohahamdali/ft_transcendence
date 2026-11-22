from django.conf import settings
from django.db import models

# OneToOneField drtha bach kola user ikon ando profil dyalo rasso
# Pillow had lib hiya li katkhalina njibo ImageField (avatar)
class Profile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="profile"
    )

    avatar = models.ImageField(
        upload_to="avatars/",
        blank=True,
        null=True
    )

    date_of_birth = models.DateField(
        blank=True,
        null=True
    )

    location = models.CharField(
        max_length=100,
        blank=True
    )

    def __str__(self):
        return f"{self.user.username}'s profile"