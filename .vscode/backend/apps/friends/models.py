from django.conf import settings
from django.db import models
from django.db.models import F, Q

class Friendship(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        ACCEPTED = "accepted", "Accepted"
        REJECTED = "rejected", "Rejected"

    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_friend_requests",
    )
    receiver = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="received_friend_requests",
    )
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PENDING
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("sender", "receiver"),
                name="friends_unique_request_direction",
            ),
            models.CheckConstraint(
                condition=~Q(sender=F("receiver")),
                name="friends_prevent_self_request",
            ),
        ]
        indexes = [
            models.Index(fields=("receiver", "status"), name="friends_receiv_3c3a4f_idx"),
            models.Index(fields=("sender", "status"), name="friends_sender_8e87d4_idx"),
        ]

    def __str__(self):
        return f"{self.sender} -> {self.receiver} ({self.status})"
