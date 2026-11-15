from datetime import timedelta

from django.contrib.auth import get_user_model
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView
from django.db.models import Q

from .models import ChatBlock, Conversation
from .serializers import ConversationSerializer, MessageSerializer
from .services import direct_room_name, get_conversation_for_room

User = get_user_model()


class ChatContactsListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        users = (
            User.objects.exclude(id=request.user.id)
            .values("id", "username", "is_online", "last_seen")
            .order_by("username")
        )

        blocked_ids = set(
            ChatBlock.objects.filter(blocker=request.user).values_list(
                "blocked_id", flat=True
            )
        )
        blocked_by_ids = set(
            ChatBlock.objects.filter(blocked=request.user).values_list(
                "blocker_id", flat=True
            )
        )
        contacts = []
        for u in users:
            room_name = direct_room_name(request.user.id, u["id"])
            is_blocked = u["id"] in blocked_ids or u["id"] in blocked_by_ids
            conv = Conversation.objects.filter(
                name=room_name, participants=request.user
            ).first()

            last_msg = None
            if conv and not is_blocked:
                last_m = conv.messages.order_by("-created_at").first()
                if last_m:
                    last_msg = {
                        "content": last_m.content,
                        "time": last_m.created_at.strftime("%H:%M"),
                        "is_me": last_m.sender_id == request.user.id,
                    }

            last_seen = u["last_seen"]
            is_online = bool(
                u["is_online"]
                and last_seen
                and last_seen >= timezone.now() - timedelta(seconds=90)
            )
            contacts.append(
                {
                    "id": u["id"],
                    "username": u["username"],
                    "is_online": is_online,
                    "room_name": room_name,
                    "last_message": last_msg,
                    "blocked_by_me": u["id"] in blocked_ids,
                    "blocked_me": u["id"] in blocked_by_ids,
                }
            )

        return Response(contacts)


class ConversationListCreateView(generics.ListCreateAPIView):
    serializer_class = ConversationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        blocked_pairs = ChatBlock.objects.filter(
            Q(blocker=self.request.user) | Q(blocked=self.request.user)
        ).values_list("blocker_id", "blocked_id")
        blocked_ids = {
            blocked_id if blocker_id == self.request.user.pk else blocker_id
            for blocker_id, blocked_id in blocked_pairs
        }
        blocked_room_names = [
            direct_room_name(self.request.user.pk, user_id)
            for user_id in blocked_ids
        ]
        return (
            self.request.user.chat_conversations.exclude(name__in=blocked_room_names)
            .order_by("-created_at")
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


class ChatBlockView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, user_id):
        blocked_user = get_object_or_404(User, pk=user_id)
        if blocked_user.pk == request.user.pk:
            return Response(
                {"detail": "You cannot block yourself."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ChatBlock.objects.get_or_create(blocker=request.user, blocked=blocked_user)
        return Response({"blocked": True}, status=status.HTTP_200_OK)

    def delete(self, request, user_id):
        ChatBlock.objects.filter(blocker=request.user, blocked_id=user_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
