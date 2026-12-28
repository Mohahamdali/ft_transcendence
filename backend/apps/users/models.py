from django.db import models
from django.contrib.auth.models import AbstractUser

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


class UserSettings(models.Model):
    class Audience(models.TextChoices):
        EVERYONE = "everyone", "Everyone"
        FRIENDS = "friends", "Friends"
        NOBODY = "nobody", "Nobody"

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="preferences")
    message_privacy = models.CharField(max_length=10, choices=Audience.choices, default=Audience.EVERYONE)
    call_privacy = models.CharField(max_length=10, choices=Audience.choices, default=Audience.FRIENDS)
    details_privacy = models.CharField(max_length=10, choices=Audience.choices, default=Audience.EVERYONE)
    show_online = models.BooleanField(default=True)
    login_alerts = models.BooleanField(default=True)
    notify_messages = models.BooleanField(default=True)
    notify_posts = models.BooleanField(default=True)
    notify_comments = models.BooleanField(default=True)
    notify_reactions = models.BooleanField(default=True)
    notify_friends = models.BooleanField(default=True)
    notify_groups = models.BooleanField(default=True)

    @classmethod
    def of(cls, user_id):
        """The saved settings, or the defaults when the user never changed any."""
        return cls.objects.filter(user_id=user_id).first() or cls(user_id=user_id)


class UserSession(models.Model):
    """A signed-in device, so that people can see and close their sessions."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="login_sessions")
    session_key = models.CharField(max_length=40, unique=True)
    user_agent = models.CharField(max_length=300, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_used = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-last_used"]


class RecoveryCode(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="recovery_codes")
    code_hash = models.CharField(max_length=64)
    used_at = models.DateTimeField(null=True, blank=True)
