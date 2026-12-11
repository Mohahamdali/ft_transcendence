
import logging
import os
import requests

logger = logging.getLogger(__name__)

NOTIFICATION_API_URL = os.getenv(
    "NOTIFICATION_API_URL",
    "http://fastify-backend/api/notifications"
)


def create_notification(
    *,
    recipient_id,
    actor_id,
    event_type,
    message,
    target_url=""
):
    if recipient_id == actor_id:
        return None

    try:
        response = requests.post(
            NOTIFICATION_API_URL,
            headers={
                "x-notification-service-secret": os.getenv(
                    "NOTIFICATION_SERVICE_SECRET"
                ),
            },
            json={
                "recipient_id": recipient_id,
                "actor_id": actor_id,
                "event_type": event_type,
                "message": message,
                "target_url": target_url,
            },
            timeout=5,
        )

        response.raise_for_status()
        return response.json()

    except requests.RequestException:
        logger.exception("Failed to create notification")
        return None


def notify_post_interactors(*, post, actor, event_type, message):
    recipient_ids = set(post.likes.values_list("user_id", flat=True))
    recipient_ids.update(post.comments.values_list("user_id", flat=True))
    recipient_ids.discard(actor.pk)
    return [
        create_notification(
            recipient_id=recipient_id,
            actor_id=actor.pk,
            event_type=event_type,
            message=message,
            target_url="/posts",
        )
        for recipient_id in recipient_ids
    ]
