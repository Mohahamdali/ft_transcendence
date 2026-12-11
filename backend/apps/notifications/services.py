import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction

from .models import Notification

logger = logging.getLogger(__name__)


def create_notification(*, recipient, actor, event_type, message, target_url=""):
    if recipient.pk == getattr(actor, "pk", None):
        return None

    notification = Notification.objects.create(
        recipient=recipient,
        actor=actor,
        event_type=event_type,
        message=message,
        target_url=target_url,
    )
    transaction.on_commit(
        lambda notification_id=notification.pk: publish_notification(notification_id)
    )
    return notification


def publish_notification(notification_id):
    notification = (
        Notification.objects.select_related("actor")
        .filter(pk=notification_id)
        .first()
    )
    if notification is None:
        return

    channel_layer = get_channel_layer()
    if channel_layer is None:
        logger.warning("Notification %s was saved but no channel layer is configured.", notification_id)
        return

    event = {
        "type": "notification_event",
        "notification": {
            "id": notification.pk,
            "event_type": notification.event_type,
            "message": notification.message,
            "target_url": notification.target_url,
            "actor_username": (
                notification.actor.username if notification.actor else None
            ),
            "is_read": notification.is_read,
            "created_at": notification.created_at.isoformat(),
        },
    }
    try:
        async_to_sync(channel_layer.group_send)(
            f"notifications_{notification.recipient_id}",
            event,
        )
    except Exception:
        logger.exception(
            "Could not deliver notification %s over WebSocket; it remains available through the API.",
            notification_id,
        )


def publish_read_state(notification):
    channel_layer = get_channel_layer()
    if channel_layer is None:
        logger.warning("Notification read state was saved but no channel layer is configured.")
        return
    try:
        async_to_sync(channel_layer.group_send)(
            f"notifications_{notification.recipient_id}",
            {
                "type": "notification_read_state",
                "notification_id": notification.pk,
                "is_read": notification.is_read,
            },
        )
    except Exception:
        logger.exception(
            "Could not deliver read state for notification %s over WebSocket.",
            notification.pk,
        )


def publish_all_read_state(recipient_id):
    channel_layer = get_channel_layer()
    if channel_layer is None:
        logger.warning("Notification read-all state was saved but no channel layer is configured.")
        return
    try:
        async_to_sync(channel_layer.group_send)(
            f"notifications_{recipient_id}",
            {"type": "notification_read_all"},
        )
    except Exception:
        logger.exception(
            "Could not deliver read-all state for recipient %s over WebSocket.",
            recipient_id,
        )


def notify_post_interactors(*, post, actor, event_type, message, target_url=None):
    recipient_ids = set(post.likes.values_list("user_id", flat=True))
    recipient_ids.update(post.comments.values_list("user_id", flat=True))
    recipient_ids.discard(actor.pk)
    from django.contrib.auth import get_user_model

    users = get_user_model().objects.filter(pk__in=recipient_ids)
    return [
        create_notification(
            recipient=user,
            actor=actor,
            event_type=event_type,
            message=message,
            target_url=target_url if target_url is not None else f"/posts/{post.pk}",
        )
        for user in users
    ]
