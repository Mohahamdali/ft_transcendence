import datetime

from django.utils import timezone
from django.utils.translation import gettext
from PIL import Image
from rest_framework import serializers
from .models import Profile

MAX_PROFILE_IMAGE_SIZE = 5 * 1024 * 1024
ALLOWED_IMAGE_CONTENT_TYPES = {
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
}
ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "GIF", "WEBP"}


def _validate_profile_image(file):
    if file is None:
        return None

    if file.size > MAX_PROFILE_IMAGE_SIZE:
        raise serializers.ValidationError(gettext("The image must be 5 MB or smaller."))

    content_type = getattr(file, "content_type", None)
    if content_type and content_type not in ALLOWED_IMAGE_CONTENT_TYPES:
        raise serializers.ValidationError(
            gettext("Unsupported format. Use JPEG, PNG, GIF or WebP.")
        )

    try:
        file.seek(0)
        with Image.open(file) as img:
            img_format = img.format
            img.verify()
        file.seek(0)
    except Exception:
        raise serializers.ValidationError(gettext("Invalid or damaged image file."))

    if img_format not in ALLOWED_PIL_FORMATS:
        raise serializers.ValidationError(
            gettext("Unsupported format. Use JPEG, PNG, GIF or WebP.")
        )

    return file


class ProfileSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)

    first_name = serializers.CharField(source="user.first_name", required=False, allow_blank=True, max_length=60)
    last_name = serializers.CharField(source="user.last_name", required=False, allow_blank=True, max_length=60)
    date_joined = serializers.DateTimeField(source="user.date_joined", read_only=True)

    bio = serializers.CharField(
        source="user.bio",
        required=False,
        allow_blank=True,
        max_length=250,
    )
    avatar = serializers.ImageField(required=False, allow_null=True)
    cover = serializers.ImageField(required=False, allow_null=True)

    class Meta:
        model = Profile
        fields = (
            "id",
            "user_id",
            "username",
            "first_name",
            "last_name",
            "date_joined",
            "bio",
            "avatar",
            "cover",
            "date_of_birth",
            "location",
        )
        read_only_fields = ("id", "user_id", "username")

    def validate_avatar(self, value):
        return _validate_profile_image(value)

    def validate_date_of_birth(self, value):
        if value is None:
            return value
        if value > timezone.localdate():
            raise serializers.ValidationError(gettext("Birth date cannot be in the future."))
        if value < datetime.date(1900, 1, 1):
            raise serializers.ValidationError(gettext("Birth date cannot be before 1900."))
        return value

    def validate_cover(self, value):
        return _validate_profile_image(value)

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", {})

        old_avatar_name = instance.avatar.name if instance.avatar else None
        old_cover_name = instance.cover.name if instance.cover else None
        avatar_updated = "avatar" in validated_data
        cover_updated = "cover" in validated_data

        avatar_storage = instance.avatar.storage if old_avatar_name else None
        cover_storage = instance.cover.storage if old_cover_name else None

        profile = super().update(instance, validated_data)

        if user_data:
            for field, value in user_data.items():
                setattr(profile.user, field, value.strip())
            profile.user.save(update_fields=list(user_data))

        if avatar_updated and old_avatar_name:
            new_avatar_name = profile.avatar.name if profile.avatar else None
            if old_avatar_name != new_avatar_name and avatar_storage:
                avatar_storage.delete(old_avatar_name)

        if cover_updated and old_cover_name:
            new_cover_name = profile.cover.name if profile.cover else None
            if old_cover_name != new_cover_name and cover_storage:
                cover_storage.delete(old_cover_name)

        return profile
