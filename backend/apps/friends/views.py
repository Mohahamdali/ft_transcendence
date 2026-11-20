from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Q
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Friendship
from .serializers import FriendshipSerializer

User = get_user_model()

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_users(request):
    users = User.objects.exclude(pk=request.user.pk).order_by("username")
    return Response([{"id": user.pk, "username": user.username} for user in users])

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_friends(request):
    rows = Friendship.objects.filter(
        Q(sender=request.user) | Q(receiver=request.user),
        status=Friendship.Status.ACCEPTED,
    ).select_related("sender", "receiver").order_by("-updated_at")
    return Response(FriendshipSerializer(rows, many=True).data)

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_friend_requests(request):
    rows = Friendship.objects.filter(
        receiver=request.user, status=Friendship.Status.PENDING
    ).select_related("sender", "receiver").order_by("-created_at")
    return Response(FriendshipSerializer(rows, many=True).data)

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_sent_requests(request):
    rows = Friendship.objects.filter(
        sender=request.user, status__in=[Friendship.Status.PENDING, Friendship.Status.REJECTED]
    ).select_related("sender", "receiver").order_by("-created_at")
    return Response(FriendshipSerializer(rows, many=True).data)

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def send_friend_request(request):
    receiver_id = request.data.get("receiver_id")
    try:
        receiver_id = int(receiver_id)
    except (TypeError, ValueError):
        return Response({"error": "Invalid receiver_id"}, status=400)

    receiver = User.objects.filter(pk=receiver_id).first()
    if receiver is None:
        return Response({"error": "User not found"}, status=404)
    if receiver.pk == request.user.pk:
        return Response({"error": "You cannot add yourself"}, status=400)

    try:
        with transaction.atomic():
            reverse_pending = Friendship.objects.select_for_update().filter(
                sender=receiver, receiver=request.user, status=Friendship.Status.PENDING
            ).first()
            if reverse_pending:
                reverse_pending.status = Friendship.Status.ACCEPTED
                reverse_pending.save(update_fields=["status", "updated_at"])
                return Response(FriendshipSerializer(reverse_pending).data, status=200)

            existing = Friendship.objects.select_for_update().filter(
                sender=request.user, receiver=receiver
            ).first()
            if existing:
                if existing.status == Friendship.Status.REJECTED:
                    existing.status = Friendship.Status.PENDING
                    existing.save(update_fields=["status", "updated_at"])
                    return Response(FriendshipSerializer(existing).data, status=201)
                return Response({"error": "Friend request already exists"}, status=409)

            friendship = Friendship.objects.create(sender=request.user, receiver=receiver)
    except IntegrityError:
        return Response({"error": "Friend request already exists"}, status=409)

    return Response(FriendshipSerializer(friendship).data, status=201)

def _change_request(request, request_id, new_status):
    friendship = Friendship.objects.filter(
        pk=request_id, receiver=request.user, status=Friendship.Status.PENDING
    ).select_related("sender", "receiver").first()
    if friendship is None:
        return Response({"error": "Friend request not found"}, status=404)
    friendship.status = new_status
    friendship.save(update_fields=["status", "updated_at"])
    return Response(FriendshipSerializer(friendship).data)

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def accept_friend_request(request, request_id):
    return _change_request(request, request_id, Friendship.Status.ACCEPTED)

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def reject_friend_request(request, request_id):
    return _change_request(request, request_id, Friendship.Status.REJECTED)

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def remove_friend(request):
    try:
        friend_id = int(request.data.get("friend_id"))
    except (TypeError, ValueError):
        return Response({"error": "Invalid friend_id"}, status=400)
    if friend_id == request.user.pk:
        return Response({"error": "You cannot remove yourself"}, status=400)
    deleted, _ = Friendship.objects.filter(
        Q(sender=request.user, receiver_id=friend_id) |
        Q(sender_id=friend_id, receiver=request.user),
        status=Friendship.Status.ACCEPTED,
    ).delete()
    if not deleted:
        return Response({"error": "Friendship not found"}, status=404)
    return Response({"message": "Friend removed successfully"})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def cancel_friend_request(request, request_id):
    friendship = Friendship.objects.filter(
        pk=request_id,
        sender=request.user,
        status=Friendship.Status.PENDING,
    ).first()

    if friendship is None:
        return Response(
            {"error": "Pending friend request not found"},
            status=404,
        )

    friendship.delete()

    return Response({
        "message": "Friend request cancelled successfully"
    })