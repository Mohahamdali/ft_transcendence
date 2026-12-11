import hashlib
import hmac
import secrets

from django.conf import settings
from django.db import models

KEY_PREFIX = "cnk"
MAX_ACTIVE_KEYS = 5


def hash_secret(secret):
    return hmac.new(settings.SECRET_KEY.encode(), secret.encode(), hashlib.sha256).hexdigest()


class ApiKey(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="api_keys",
    )
    name = models.CharField(max_length=50)
    prefix = models.CharField(max_length=16, unique=True)
    key_hash = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-pk"]

    def __str__(self):
        return f"{self.name} ({self.prefix})"

    @classmethod
    def issue(cls, owner, name):
        prefix = secrets.token_hex(6)
        secret = secrets.token_urlsafe(32)
        api_key = cls.objects.create(owner=owner, name=name, prefix=prefix, key_hash=hash_secret(secret))
        return api_key, f"{KEY_PREFIX}_{prefix}_{secret}"

    @classmethod
    def find(cls, raw_key):
        parts = raw_key.split("_", 2)
        if len(parts) != 3 or parts[0] != KEY_PREFIX:
            return None
        api_key = cls.objects.select_related("owner").filter(prefix=parts[1], revoked_at__isnull=True).first()
        if api_key is None or not hmac.compare_digest(api_key.key_hash, hash_secret(parts[2])):
            return None
        return api_key
