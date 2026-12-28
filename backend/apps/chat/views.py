from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import CharField, Count, F, Max, Q, Value
from django.db.models.functions import Concat, Trim
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.translation import gettext
from rest_framework import generics, permissions
from rest_framework import status
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from apps.notifications.models import Notification
from apps.notifications.services import create_notification
from apps.profiles.models import Profile
from .attachments import prepare_attachment
from .models import ChatBlock, GroupRead, Message
from .serializers import ConversationSerializer, MessageSerializer
from .services import (
    VOICE_MAX_BYTES,
    VOICE_MAX_SECONDS,
    broadcast_message,
    chat_block_status,
    create_message,
    direct_room_name,
    get_conversation_for_room,
    other_user_id_from_room,
    voice_extension,
)

User = get_user_model()


class ChatContactsListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        blocked_by_me, blocked_me, blocked_ids = chat_block_status(request.user)
        conversations = (
            request.user.chat_conversations
            .annotate(
                last_message_at=Max("messages__created_at"),
                unread_count=Count(
                    "messages",
                    distinct=True,
                    filter=Q(messages__read_at__isnull=True)
                    & ~Q(messages__sender=request.user),
                ),
            )
            .filter(Q(explicitly_started=True) | Q(messages__isnull=False))
            .distinct()
            .order_by(F("last_message_at").desc(nulls_last=True), "-created_at")
        )

        conversation_users = []
        groups = []
        for conversation in conversations:
            if conversation.is_group:
                groups.append(self.group_contact(request, conversation))
                continue
            other_id = other_user_id_from_room(conversation.name, request.user.pk)
            if (
                other_id is not None
                and conversation.participants.filter(pk=other_id).exists()
            ):
                conversation_users.append((conversation, other_id))

        users = User.objects.filter(
            pk__in={other_id for _, other_id in conversation_users}
        ).in_bulk()
        profiles = Profile.objects.filter(user_id__in=users).only(
            "user_id", "avatar"
        ).in_bulk(field_name="user_id")
        contacts = []
        for conversation, other_id in conversation_users:
            other_user = users.get(other_id)
            if other_user is None:
                continue
            profile = profiles.get(other_id)
            is_blocked = other_id in blocked_ids
            last_message = (
                None
                if is_blocked
                else conversation.messages.order_by("-created_at").first()
            )
            last_seen = other_user.last_seen
            is_online = bool(
                other_user.is_online
                and last_seen
                and last_seen >= timezone.now() - timedelta(seconds=90)
            )
            contacts.append(
                {
                    "id": other_id,
                    "username": other_user.username,
                    "display_name": (
                        f"{other_user.first_name} {other_user.last_name}".strip()
                        or other_user.username
                    ),
                    "avatar": (
                        request.build_absolute_uri(profile.avatar.url)
                        if profile and profile.avatar
                        else None
                    ),
                    "is_online": is_online,
                    "last_seen": last_seen.isoformat() if last_seen else None,
                    "room_name": conversation.name,
                    "last_message": (
                        {
                            "content": last_message.content,
                            "is_audio": bool(last_message.audio),
                            "kind": last_message.kind,
                            "sent_at": last_message.created_at.isoformat(),
                            "time": last_message.created_at.strftime("%H:%M"),
                            "is_me": last_message.sender_id == request.user.id,
                        }
                        if last_message
                        else None
                    ),
                    "unread_count": 0 if is_blocked else conversation.unread_count,
                    "blocked_by_me": other_id in blocked_by_me,
                    "blocked_me": other_id in blocked_me,
                    "is_group": False,
                    "last_activity": conversation.last_message_at or conversation.created_at,
                }
            )

        contacts += groups
        contacts.sort(key=lambda contact: contact["last_activity"], reverse=True)
        return Response(contacts)

    def group_contact(self, request, conversation):
        last_message = conversation.messages.select_related("sender").order_by("-created_at").first()
        read = GroupRead.objects.filter(conversation=conversation, user=request.user).first()
        return {
            "id": None,
            "username": conversation.title,
            "display_name": conversation.title,
            "avatar": None,
            "is_online": False,
            "last_seen": None,
            "room_name": conversation.name,
            "last_message": (
                {
                    "content": last_message.content,
                    "is_audio": bool(last_message.audio),
                    "kind": last_message.kind,
                    "sent_at": last_message.created_at.isoformat(),
                    "time": last_message.created_at.strftime("%H:%M"),
                    "is_me": last_message.sender_id == request.user.pk,
                    "sender": last_message.sender.username,
                }
                if last_message
                else None
            ),
            "unread_count": Message.objects.filter(
                conversation=conversation, pk__gt=read.last_message_id if read else 0
            ).exclude(sender=request.user).count(),
            "blocked_by_me": False,
            "blocked_me": False,
            "is_group": True,
            "member_count": conversation.participants.count(),
            "last_activity": conversation.last_message_at or conversation.created_at,
        }


class ConversationListCreateView(generics.ListCreateAPIView):
    serializer_class = ConversationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        _, _, blocked_ids = chat_block_status(self.request.user)
        blocked_room_names = [
            direct_room_name(self.request.user.pk, user_id)
            for user_id in blocked_ids
        ]
        return (
            self.request.user.chat_conversations.exclude(name__in=blocked_room_names)
            .annotate(last_message_at=Max("messages__created_at"))
            .filter(Q(explicitly_started=True) | Q(messages__isnull=False))
            .order_by(F("last_message_at").desc(nulls_last=True), "-created_at")
            .distinct()
        )

    def perform_create(self, serializer):
        conv = serializer.save()
        conv.participants.add(self.request.user)


class MessageListView(generics.ListAPIView):
    serializer_class = MessageSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        room_name = self.kwargs.get("room_name", "")
        conversation = get_conversation_for_room(
            self.request.user, room_name, create=False
        )
        if conversation is None:
            raise Http404
        return conversation.messages.select_related("sender").order_by("created_at")


def reply_id(request):
    """Multipart forms carry the id of the answered message as text."""
    value = str(request.data.get("reply_to", ""))
    return int(value) if value.isdecimal() and len(value) < 19 else None


class VoiceMessageThrottle(UserRateThrottle):
    scope = "voice_message"
    rate = "30/min"


class VoiceMessageView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser]
    throttle_classes = [VoiceMessageThrottle]

    def post(self, request, room_name):
        conversation = get_conversation_for_room(request.user, room_name, create=False)
        if conversation is None:
            raise Http404

        audio = request.FILES.get("audio")
        if audio is None or audio.size == 0:
            return Response({"error": gettext("A voice recording is required.")}, status=status.HTTP_400_BAD_REQUEST)
        if audio.size > VOICE_MAX_BYTES:
            return Response({"error": gettext("The voice message is too large.")}, status=status.HTTP_400_BAD_REQUEST)
        extension = voice_extension(audio)
        if extension is None:
            return Response({"error": gettext("Unsupported audio format.")}, status=status.HTTP_400_BAD_REQUEST)
        try:
            duration = int(request.data.get("duration", ""))
        except (TypeError, ValueError):
            duration = 0
        if not 1 <= duration <= VOICE_MAX_SECONDS:
            return Response({"error": gettext("Invalid voice message duration.")}, status=status.HTTP_400_BAD_REQUEST)

        audio.name = f"voice{extension}"
        message = create_message(
            conversation.pk,
            request.user,
            other_user_id_from_room(room_name, request.user.pk),
            reply_to_id=reply_id(request),
            audio=audio,
            audio_duration=duration,
        )
        if message is None:
            raise Http404

        return Response(broadcast_message(room_name, message), status=status.HTTP_201_CREATED)


class AttachmentThrottle(UserRateThrottle):
    scope = "chat_attachment"
    rate = "30/min"


class AttachmentView(APIView):
    """Sends one file, with an optional caption."""

    parser_classes = [MultiPartParser]
    throttle_classes = [AttachmentThrottle]

    def post(self, request, room_name):
        conversation = get_conversation_for_room(request.user, room_name, create=False)
        if conversation is None:
            raise Http404
        upload = request.FILES.get("file")
        caption = str(request.data.get("message", "")).strip()
        if upload is None:
            return Response({"error": gettext("Choose a file to send.")}, status=status.HTTP_400_BAD_REQUEST)
        if len(caption) > 2000:
            return Response(
                {"error": gettext("Messages must be %(limit)d characters or fewer.") % {"limit": 2000}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            fields = prepare_attachment(upload)
        except ValueError as error:
            message = (
                gettext("Files can be up to 10 MB, and photos up to 5 MB.")
                if str(error) == "size"
                else gettext("This type of file can't be sent.")
            )
            return Response({"error": message}, status=status.HTTP_400_BAD_REQUEST)
        message = create_message(
            conversation.pk,
            request.user,
            other_user_id_from_room(room_name, request.user.pk),
            content=caption,
            reply_to_id=reply_id(request),
            **fields,
        )
        if message is None:
            raise Http404
        return Response(broadcast_message(room_name, message), status=status.HTTP_201_CREATED)


class UserSearchView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        query = request.query_params.get("q", "").strip()
        if not query:
            return Response([])
        if len(query) > 100:
            return Response(
                {"detail": gettext("Search text must be 100 characters or fewer.")},
                status=status.HTTP_400_BAD_REQUEST,
            )

        display_name = Trim(
            Concat(
                "first_name",
                Value(" "),
                "last_name",
                output_field=CharField(),
            )
        )
        users = list(
            User.objects.exclude(pk=request.user.pk)
            .annotate(display_name=display_name)
            .filter(
                Q(username__icontains=query) | Q(display_name__icontains=query)
            )
            .order_by("username")
            .distinct()[:25]
        )
        profiles = Profile.objects.filter(
            user_id__in=[user.pk for user in users]
        ).only("user_id", "avatar").in_bulk(field_name="user_id")
        _, _, blocked_ids = chat_block_status(request.user)

        return Response(
            [
                {
                    "id": user.pk,
                    "username": user.username,
                    "display_name": user.display_name or user.username,
                    "avatar": (
                        request.build_absolute_uri(profiles[user.pk].avatar.url)
                        if user.pk in profiles and profiles[user.pk].avatar
                        else None
                    ),
                    "can_message": user.pk not in blocked_ids,
                }
                for user in users
            ]
        )


class ChatBlockListView(APIView):
    def get(self, request):
        blocks = ChatBlock.objects.filter(blocker=request.user).select_related("blocked").order_by("-created_at")
        return Response([{"id": block.blocked_id, "username": block.blocked.username} for block in blocks])


class ChatBlockView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, user_id):
        blocked_user = get_object_or_404(User, pk=user_id)
        if blocked_user.pk == request.user.pk:
            return Response(
                {"detail": gettext("You cannot block yourself.")},
                status=status.HTTP_400_BAD_REQUEST,
            )
        _, created = ChatBlock.objects.get_or_create(blocker=request.user, blocked=blocked_user)
        if created:
            create_notification(
                recipient=request.user,
                actor=blocked_user,
                event_type=Notification.EventType.USER_BLOCKED,
                message=f"You blocked {blocked_user.username}.",
                target_url=f"/profile/{blocked_user.pk}",
            )
        return Response({"blocked": True}, status=status.HTTP_200_OK)

    def delete(self, request, user_id):
        deleted, _ = ChatBlock.objects.filter(blocker=request.user, blocked_id=user_id).delete()
        unblocked_user = User.objects.filter(pk=user_id).first()
        if deleted and unblocked_user is not None:
            create_notification(
                recipient=request.user,
                actor=unblocked_user,
                event_type=Notification.EventType.USER_UNBLOCKED,
                message=f"You unblocked {unblocked_user.username}.",
                target_url=f"/profile/{unblocked_user.pk}",
            )
        return Response(status=status.HTTP_204_NO_CONTENT)
