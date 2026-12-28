import os
import uuid

from django.conf import settings
from django.db import models


def voice_upload_path(instance, filename):
    return f"chat/voice/{uuid.uuid4().hex}{os.path.splitext(filename)[1]}"


def attachment_upload_path(instance, filename):
    return f"chat/files/{uuid.uuid4().hex}{os.path.splitext(filename)[1].lower()}"


class Conversation(models.Model):
    name = models.CharField(max_length=255, unique=True)
    participants = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        related_name="chat_conversations",
        blank=True,
    )
    explicitly_started = models.BooleanField(default=False)
    is_group = models.BooleanField(default=False)
    title = models.CharField(max_length=80, blank=True)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="owned_group_chats",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Message(models.Model):
    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_messages",
    )
    content = models.TextField(max_length=2000, blank=True)
    audio = models.FileField(upload_to=voice_upload_path, blank=True)
    audio_duration = models.PositiveSmallIntegerField(null=True, blank=True)
    attachment = models.FileField(upload_to=attachment_upload_path, blank=True)
    attachment_name = models.CharField(max_length=180, blank=True)
    attachment_size = models.PositiveIntegerField(null=True, blank=True)
    attachment_kind = models.CharField(max_length=5, blank=True)  # image, video or file
    reply_to = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="replies")
    game = models.ForeignKey("games.Game", on_delete=models.CASCADE, null=True, blank=True, related_name="messages")
    deleted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.sender.username}: {self.content[:20]}"

    @property
    def kind(self):
        if self.deleted_at:
            return "deleted"
        if self.audio:
            return "audio"
        if self.game_id:
            return "game"
        return self.attachment_kind or "text"


class MessageReaction(models.Model):
    """One emoji per person on a message."""

    message = models.ForeignKey(Message, on_delete=models.CASCADE, related_name="reactions")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="message_reactions")
    emoji = models.CharField(max_length=8)

    class Meta:
        ordering = ["pk"]
        constraints = [
            models.UniqueConstraint(fields=["message", "user"], name="unique_message_reaction")
        ]


class ChatBlock(models.Model):
    blocker = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_blocks_created",
    )
    blocked = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="chat_blocks_received",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["blocker", "blocked"],
                name="unique_chat_block",
            ),
            models.CheckConstraint(
                condition=~models.Q(blocker=models.F("blocked")),
                name="chat_block_cannot_block_self",
            ),
        ]


class GroupRead(models.Model):
    """The last message each member has seen in a group chat."""

    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="group_reads")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="group_reads")
    last_message_id = models.BigIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["conversation", "user"], name="unique_group_read")
        ]
