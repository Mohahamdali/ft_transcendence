from django.contrib.auth import get_user_model
from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import Conversation, Message
from .serializers import ConversationSerializer, MessageSerializer

User = get_user_model()


class ChatContactsListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        users = (
            User.objects.exclude(id=request.user.id)
            .values("id", "username", "is_online")
            .order_by("username")
        )

        contacts = []
        for u in users:
            names = sorted([request.user.username, u["username"]])
            room_name = f"dm_{names[0]}_{names[1]}"
            conv = Conversation.objects.filter(name=room_name).first()

            last_msg = None
            if conv:
                last_m = conv.messages.order_by("-created_at").first()
                if last_m:
                    last_msg = {
                        "content": last_m.content,
                        "time": last_m.created_at.strftime("%H:%M"),
                        "is_me": last_m.sender_id == request.user.id,
                    }

            contacts.append(
                {
                    "id": u["id"],
                    "username": u["username"],
                    "is_online": u["is_online"],
                    "room_name": room_name,
                    "last_message": last_msg,
                }
            )

        return Response(contacts)


class ConversationListCreateView(generics.ListCreateAPIView):
    serializer_class = ConversationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return self.request.user.chat_conversations.all().order_by("-created_at")

    def perform_create(self, serializer):
        conv = serializer.save()
        conv.participants.add(self.request.user)


class MessageListView(generics.ListAPIView):
    serializer_class = MessageSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        room_name = self.kwargs.get("room_name", "")
        return Message.objects.filter(conversation__name=room_name).order_by("created_at")
