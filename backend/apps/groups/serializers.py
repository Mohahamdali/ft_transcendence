from django.utils.translation import gettext
from rest_framework import serializers

from apps.core.images import clean_image

from .models import Group


class GroupSerializer(serializers.ModelSerializer):
    cover = serializers.ImageField(required=False, allow_null=True)
    member_count = serializers.IntegerField(read_only=True)
    my_role = serializers.CharField(read_only=True, allow_null=True)

    class Meta:
        model = Group
        fields = ["id", "name", "description", "cover", "privacy", "created_at", "member_count", "my_role"]
        read_only_fields = ["id", "created_at"]

    def validate_name(self, value):
        if len(value.strip()) < 3:
            raise serializers.ValidationError(gettext("Use at least 3 characters."))
        return value.strip()

    def validate_cover(self, value):
        if not value:
            return ""
        try:
            return clean_image(value)
        except ValueError:
            raise serializers.ValidationError(gettext("Use a JPEG, PNG, GIF or WebP image of 5 MB or less."))
