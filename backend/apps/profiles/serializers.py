# Serializer hiya li katkhali DRF change les donnees dyali mn DB l JSON format bach Frontend i9dar i9raha l3akso shih 

from rest_framework import serializers
from .models import Profile


class ProfileSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    username = serializers.CharField(source="user.username", read_only=True)

    bio = serializers.CharField(
        source="user.bio",
        required=False,
        allow_blank=True,
        max_length=250
    )

    class Meta:
        model = Profile
        fields = (
            "id",
            "user_id",
            "username",
            "bio",
            "avatar",
            "date_of_birth",
            "location",
        )
        read_only_fields = ("id", "user_id", "username")

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", {})
        bio = user_data.get("bio")

        profile = super().update(instance, validated_data)

        if bio is not None:
            profile.user.bio = bio
            profile.user.save(update_fields=["bio"])

        return profile