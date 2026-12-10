"""Shared online-presence tracking.

Every open WebSocket of a user (site-wide connection in the nav bar, chat rooms)
is stored in a Redis sorted set with a timestamp. A user is online while at
least one connection has sent a heartbeat recently.
The chat consumer uses the same key, so both stay in sync.
"""
import time

from asgiref.sync import async_to_sync
from channels.db import database_sync_to_async
from channels.layers import get_channel_layer
from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import timezone
from redis.asyncio import Redis
from redis import Redis as SyncRedis

PRESENCE_TTL_SECONDS = 120
PRESENCE_STALE_SECONDS = 90
STATUS_GROUP = "profile_updates"


def presence_key(user_id):
    return f"chat:presence:{user_id}"


@database_sync_to_async
def _save_status(user_id, is_online):
    get_user_model().objects.filter(pk=user_id).update(
        is_online=is_online, last_seen=timezone.now()
    )


async def update_presence(redis, channel_layer, user_id, channel_name, connected):
    """Add/refresh (connected=True) or remove this connection, then save + broadcast status."""
    key = presence_key(user_id)
    now = time.time()
    if connected:
        await redis.zadd(key, {channel_name: now})
    else:
        await redis.zrem(key, channel_name)
    await redis.zremrangebyscore(key, "-inf", now - PRESENCE_STALE_SECONDS)
    await redis.expire(key, PRESENCE_TTL_SECONDS)
    is_online = await redis.zcard(key) > 0
    await _save_status(user_id, is_online)
    if channel_layer is not None:
        await channel_layer.group_send(
            STATUS_GROUP,
            {"type": "user_status", "user_id": user_id, "is_online": is_online},
        )
    return is_online


def async_redis():
    return Redis.from_url(settings.REDIS_URL, decode_responses=True)


def force_offline(user_id):
    """Used on logout: forget every connection and mark the user offline now."""
    try:
        SyncRedis.from_url(settings.REDIS_URL).delete(presence_key(user_id))
    except Exception:
        pass
    get_user_model().objects.filter(pk=user_id).update(
        is_online=False, last_seen=timezone.now()
    )
    channel_layer = get_channel_layer()
    if channel_layer is not None:
        async_to_sync(channel_layer.group_send)(
            STATUS_GROUP,
            {"type": "user_status", "user_id": user_id, "is_online": False},
        )
