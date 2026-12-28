from django.conf import settings
from django.db import models


class Notification(models.Model):
    class EventType(models.TextChoices):
        POST_CREATED = "post_created", "Post created"
        POST_UPDATED = "post_updated", "Post updated"
        POST_DELETED = "post_deleted", "Post deleted"
        POST_LIKED = "post_liked", "Post liked"
        POST_REACTION_UPDATED = "post_reaction_updated", "Post reaction updated"
        POST_UNLIKED = "post_unliked", "Post unliked"
        COMMENT_CREATED = "comment_created", "Comment created"
        COMMENT_DELETED = "comment_deleted", "Comment deleted"
        COMMENT_REPLIED = "comment_replied", "Comment replied"
        COMMENT_LIKED = "comment_liked", "Comment liked"
        FRIEND_REQUEST = "friend_request", "Friend request"
        FRIEND_REQUEST_ACCEPTED = "friend_request_accepted", "Friend request accepted"
        FRIEND_REQUEST_REJECTED = "friend_request_rejected", "Friend request rejected"
        FRIEND_REQUEST_CANCELLED = "friend_request_cancelled", "Friend request cancelled"
        FRIEND_REMOVED = "friend_removed", "Friend removed"
        MESSAGE_RECEIVED = "message_received", "Message received"
        PROFILE_UPDATED = "profile_updated", "Profile updated"
        CALL_MISSED = "call_missed", "Call missed"
        GROUP_JOIN_REQUEST = "group_join_request", "Group join request"
        GROUP_JOIN_APPROVED = "group_join_approved", "Group join approved"
        GROUP_CHAT_ADDED = "group_chat_added", "Added to a group chat"
        GAME_INVITE = "game_invite", "Game invitation"
        REEL_LIKED = "reel_liked", "Reel liked"
        REEL_COMMENTED = "reel_commented", "Reel commented"
        USER_BLOCKED = "user_blocked", "User blocked"
        USER_UNBLOCKED = "user_unblocked", "User unblocked"

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notifications_sent",
    )
    event_type = models.CharField(max_length=32, choices=EventType.choices)
    message = models.CharField(max_length=300)
    target_url = models.CharField(max_length=500, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [
            models.Index(
                fields=["recipient", "is_read", "-created_at"],
                name="notif_recipient_read_date_idx",
            ),
        ]

    def __str__(self):
        return f"Notification for {self.recipient_id}: {self.event_type}"
