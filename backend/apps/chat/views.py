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
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.models import Notification
from apps.notifications.services import create_notification
from apps.profiles.models import Profile
from .models import ChatBlock, Conversation
from .serializers import ConversationSerializer, MessageSerializer
from .services import (
    chat_block_status,
    direct_room_name,
    get_conversation_for_room,
    other_user_id_from_room,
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
                    filter=Q(messages__read_at__isnull=True)
                    & ~Q(messages__sender=request.user),
                ),
            )
            .filter(Q(explicitly_started=True) | Q(messages__isnull=False))
            .distinct()
            .order_by(F("last_message_at").desc(nulls_last=True), "-created_at")
        )

        conversation_users = []
        for conversation in conversations:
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
                            "time": last_message.created_at.strftime("%H:%M"),
                            "is_me": last_message.sender_id == request.user.id,
                        }
                        if last_message
                        else None
                    ),
                    "unread_count": 0 if is_blocked else conversation.unread_count,
                    "blocked_by_me": other_id in blocked_by_me,
                    "blocked_me": other_id in blocked_me,
                }
            )

        return Response(contacts)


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
