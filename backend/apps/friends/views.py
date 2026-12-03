from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Q # bach n9dar nbdir OR ola AND fi DB
from rest_framework import status #HTTP Status Codes ex : HTTP_404_NOT_FOUND
from rest_framework.decorators import api_view, permission_classes
# fun -> api o  qui defini had permission_classes les permission necessaire pour acceder a had API
from rest_framework.permissions import IsAuthenticated # pour verife que l utilisateur est connecter 9bal m use API
from rest_framework.response import Response #kan raj3o bih l resultat dyal had API bach ytsift l frontend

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

#homa li msiftin lik o mkhalihom pending
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_friend_requests(request):
    rows = Friendship.objects.filter(
        receiver=request.user, status=Friendship.Status.PENDING
    ).select_related("sender", "receiver").order_by("-created_at")
    return Response(FriendshipSerializer(rows, many=True).data)

#ana li msiftin  o mkhalini  pending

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
        # hna nta deja msift liya demmande alors khasni ghir n9blo bach nwliw amie 
        # impossi nta msift liya demmande o n3awd nsifto lik hta ana
        with transaction.atomic(): #100dh ila w9a3 lina chi err fi had block o kolchi ghadi 
            # ytraja3 l7al dyalo likant 9bal kirja3 bi Rollback sinon commit ila daz kolchi bikhir

            # had ki traite liya wax deja had siyad li ana bghit nsift lih had demmande invitaion 
            # wach deja msift liya Ya3ni khasni ghir acceptih o sff hna wlina amie 

            # select_for_update kandiro biha lock 3la had row li ghadi n9raw bach 
            # ila kan chi wahed akhor bghah y9ra had row f nafs lwa9t ghadi ytsana hta 
            # ykml had transaction o ydir commit ola rollback 
            reverse_pending = Friendship.objects.select_for_update().filter(
                sender=receiver, receiver=request.user, status=Friendship.Status.PENDING
            ).first()
            if reverse_pending:
                reverse_pending.status = Friendship.Status.ACCEPTED
                reverse_pending.save(update_fields=["status", "updated_at"])
                return Response(FriendshipSerializer(reverse_pending).data, status=200)

            # kan verifie wach ana deja sift lih o wach rejected ola mzl pending 
            # o ila rejected kanbdlo l status dyalo l pending o kan3awd nsifto lih 
            existing = Friendship.objects.select_for_update().filter(
                sender=request.user, receiver=receiver
            ).first()
            if existing:
                if existing.status == Friendship.Status.REJECTED:
                    existing.status = Friendship.Status.PENDING
                    existing.save(update_fields=["status", "updated_at"])
                    return Response(FriendshipSerializer(existing).data, status=201)
                return Response({"error": "Friend request already exists"}, status=409)
            # hna ila ma kanch chi wahed msift liya demmande o ana bghit nsifto lih daba
            #  ghadi ncreate lih had demmande
            friendship = Friendship.objects.create(sender=request.user, receiver=receiver)
    except IntegrityError: #Exception  jaya Django Database layer
        return Response({"error": "Friend request already exists"}, status=409)

    # ila kolchi mzyan ghadi n3awd n9ra had row li createit bach nreturnih l user  raj3o resultat Frontend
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
    friendship = Friendship.objects.filter(pk=request_id, sender=request.user,status=Friendship.Status.PENDING).first()
    if friendship is None:
        return Response(
            {"error": "Pending friend request not found"}, status=404)
    friendship.delete()
    return Response({"message": "Friend request cancelled successfully"})