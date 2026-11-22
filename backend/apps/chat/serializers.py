from rest_framework import serializers
from .models import Conversation, Message


class MessageSerializer(serializers.ModelSerializer):
    sender_username = serializers.CharField(source="sender.username", read_only=True)

    class Meta:
        model = Message
        fields = ["id", "conversation", "sender_username", "content", "created_at"]
        read_only_fields = ["id", "created_at", "sender_username"]


class ConversationSerializer(serializers.ModelSerializer):
    messages_count = serializers.IntegerField(source="messages.count", read_only=True)

    class Meta:
        model = Conversation
        fields = ["id", "name", "created_at", "messages_count"]
        read_only_fields = ["id", "created_at", "messages_count"]
