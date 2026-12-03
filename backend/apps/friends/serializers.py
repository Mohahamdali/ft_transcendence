from rest_framework import serializers
from .models import Friendship

class FriendshipSerializer(serializers.ModelSerializer):
    sender_username = serializers.CharField(source="sender.username", read_only=True)
    receiver_username = serializers.CharField(source="receiver.username", read_only=True)

    class Meta:
        model = Friendship
        fields = (
            "id", "sender", "sender_username", "receiver",
            "receiver_username", "status", "created_at",
        )
        read_only_fields = fields
