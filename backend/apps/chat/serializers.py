from django.contrib.auth import get_user_model
from django.utils.translation import gettext
from rest_framework import serializers

from .models import Conversation, Message
from .services import get_direct_conversation, privacy_allows_message


class MessageSerializer(serializers.ModelSerializer):
    sender_username = serializers.CharField(source="sender.username", read_only=True)
    audio_url = serializers.SerializerMethodField()

    def get_audio_url(self, message):
        return message.audio.url if message.audio else None

    class Meta:
        model = Message
        fields = [
            "id",
            "conversation",
            "sender_username",
            "content",
            "audio_url",
            "audio_duration",
            "created_at",
            "read_at",
        ]
        read_only_fields = ["id", "created_at", "read_at", "sender_username"]


class ConversationSerializer(serializers.ModelSerializer):
    messages_count = serializers.IntegerField(source="messages.count", read_only=True)
    recipient_id = serializers.PrimaryKeyRelatedField(
        queryset=get_user_model().objects.all(),
        source="recipient",
        write_only=True,
        required=False,
    )

    class Meta:
        model = Conversation
        fields = ["id", "name", "created_at", "messages_count", "recipient_id"]
        read_only_fields = ["id", "name", "created_at", "messages_count"]

    def validate_recipient_id(self, recipient):
        if recipient.pk == self.context["request"].user.pk:
            raise serializers.ValidationError(gettext("You cannot chat with yourself."))
        return recipient

    def create(self, validated_data):
        recipient = validated_data.get("recipient")
        if recipient is None:
            raise serializers.ValidationError(
                {"recipient_id": gettext("This field is required.")}
            )
        conversation = get_direct_conversation(
            self.context["request"].user, recipient.pk
        )
        if conversation is None:
            raise serializers.ValidationError(
                {"recipient_id": gettext("This conversation is not available.")}
            )
        if not privacy_allows_message(conversation, self.context["request"].user.pk, recipient.pk):
            raise serializers.ValidationError(
                {"recipient_id": gettext("This person only accepts messages from friends.")}
            )
        if not conversation.explicitly_started:
            conversation.explicitly_started = True
            conversation.save(update_fields=["explicitly_started"])
        return conversation
