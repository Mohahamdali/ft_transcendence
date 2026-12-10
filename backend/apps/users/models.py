from django.db import models
from django.contrib.auth.models import AbstractUser

from datetime import date

# Create your models here.
class User(AbstractUser):
    email = models.EmailField(unique=True)
    email_verified = models.BooleanField(default=False)
    bio = models.TextField(max_length=250, blank=True)
    is_online = models.BooleanField(default=False)
    last_seen = models.DateTimeField(null=True,blank=True)
    intra_id = models.IntegerField(unique=True, null=True, blank=True)
    totp_secret = models.CharField(max_length=32, blank=True)
    two_factor_enabled = models.BooleanField(default=False)
    totp_last_step = models.BigIntegerField(null=True, blank=True)
    def __str__(self):
        return self.username