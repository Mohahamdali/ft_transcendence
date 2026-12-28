import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.conf import settings

from apps.users.sessions import RevocableSocketMixin

from . import services
from .models import Call

MAX_SIGNAL_BYTES = 64 * 1024


class CallConsumer(RevocableSocketMixin, AsyncJsonWebsocketConsumer):
    """Rings people and passes WebRTC setup messages between the two browsers.

    Sound and picture never go through here: they flow encrypted between the browsers.
    """

    async def connect(self):
        self.call_id = None
        self.user = self.scope.get("user")
        if not self.user or not self.user.is_authenticated:
            await self.close(code=4401)
            return
        self.group = f"calls_{self.user.pk}"
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self.join_session_group()
        await self.accept()

    async def disconnect(self, close_code):
        if not hasattr(self, "group"):
            return
        await self.channel_layer.group_discard(self.group, self.channel_name)
        await self.leave_session_group()
        if self.call_id:
            await self.finish(self.call_id)

    @classmethod
    async def decode_json(cls, text_data):
        try:
            return json.loads(text_data)
        except ValueError:
            return None

    async def receive_json(self, content, **kwargs):
        if not isinstance(content, dict):
            return
        handler = {
            "start": self.on_start,
            "accept": self.on_accept,
            "end": self.on_end,
            "signal": self.on_signal,
            "ping": self.on_ping,
        }.get(content.get("type"))
        if handler:
            await handler(content)

    async def on_start(self, content):
        to = content.get("to")
        if type(to) is not int or self.call_id:
            await self.send_json({"type": "failed", "reason": "unavailable"})
            return
        call, reason = await database_sync_to_async(services.start_call)(self.user, to, content.get("video") is True)
        if call is None:
            await self.send_json({"type": "failed", "reason": reason})
            return
        self.call_id = str(call.pk)
        await database_sync_to_async(services.set_line)(self.call_id, "caller", self.channel_name)
        await self.send_json({"type": "started", "id": self.call_id, "ice_servers": settings.ICE_SERVERS})
        avatar = await self.my_avatar()
        await self.channel_layer.group_send(
            f"calls_{call.callee_id}",
            {
                "type": "call_event",
                "payload": {
                    "type": "incoming",
                    "id": self.call_id,
                    "video": call.video,
                    "from": {"id": self.user.pk, "username": self.user.username, "avatar": avatar},
                },
            },
        )

    async def on_accept(self, content):
        if self.call_id:
            return
        call = await database_sync_to_async(services.answer_call)(content.get("id"), self.user.pk)
        if call is None:
            await self.send_json({"type": "ended", "id": content.get("id"), "reason": "ended"})
            return
        self.call_id = str(call.pk)
        await database_sync_to_async(services.set_line)(self.call_id, "callee", self.channel_name)
        await self.send_json({"type": "connected", "id": self.call_id, "ice_servers": settings.ICE_SERVERS})
        await self.channel_layer.group_send(
            self.group,
            {"type": "call_event", "payload": {"type": "handled", "id": self.call_id}, "except": self.channel_name},
        )
        await self.to_peer({"type": "accepted", "id": self.call_id})

    async def on_end(self, content):
        await self.finish(content.get("id"))

    async def on_signal(self, content):
        data = content.get("data")
        if self.call_id and isinstance(data, dict) and len(json.dumps(data)) <= MAX_SIGNAL_BYTES:
            await self.to_peer({"type": "signal", "id": self.call_id, "data": data})

    async def on_ping(self, content):
        if self.call_id:
            await database_sync_to_async(services.touch)(self.call_id)

    async def finish(self, call_id):
        if call_id == self.call_id:
            self.call_id = None
        call, reason = await database_sync_to_async(services.finish_call)(call_id, self.user.pk)
        if call is None:
            return
        for user_id in (call.caller_id, call.callee_id):
            await self.channel_layer.group_send(
                f"calls_{user_id}",
                {"type": "call_event", "payload": {"type": "ended", "id": str(call.pk), "reason": reason}},
            )

    async def to_peer(self, payload):
        line = await self.peer_channel()
        if line:
            await self.channel_layer.send(line, {"type": "call_event", "payload": payload})

    @database_sync_to_async
    def peer_channel(self):
        call = Call.objects.filter(pk=self.call_id, status=Call.Status.ACTIVE).first()
        return services.peer_line(call, self.user.pk) if call else None

    @database_sync_to_async
    def my_avatar(self):
        profile = getattr(self.user, "profile", None)
        return profile.avatar.url if profile and profile.avatar else None

    async def call_event(self, event):
        if event.get("except") == self.channel_name:
            return
        payload = event["payload"]
        if payload["type"] == "ended" and payload["id"] == self.call_id:
            self.call_id = None
        await self.send_json(payload)
