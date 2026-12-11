from datetime import timedelta

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Q # bach n9dar nbdir OR ola AND fi DB
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.translation import gettext
from rest_framework import status #HTTP Status Codes ex : HTTP_404_NOT_FOUND
from rest_framework.decorators import api_view, permission_classes
# fun -> api o  qui defini had permission_classes les permission necessaire pour acceder a had API
from rest_framework.permissions import IsAuthenticated # pour verife que l utilisateur est connecter 9bal m use API
from rest_framework.response import Response #kan raj3o bih l resultat dyal had API bach ytsift l frontend

from apps.notifications.models import Notification
from apps.notifications.services import create_notification

from .models import Friendship
from .serializers import FriendshipSerializer

User = get_user_model()


def _broadcast_friends_changed(*user_ids):
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    async_to_sync(channel_layer.group_send)(
        "profile_updates",
        {"type": "friends.changed", "user_ids": list(user_ids)},
    )


def _notify_friend(recipient, actor, event_type, message):
    return create_notification(
        recipient=recipient,
        actor=actor,
        event_type=event_type,
        message=message,
        target_url="/friends",
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_users(request):
    users = list(User.objects.exclude(pk=request.user.pk).order_by("username"))
    my_friend_ids = _accepted_friend_ids(request.user.pk)
    user_ids = {u.pk for u in users}

    friend_edges = Friendship.objects.filter(
        Q(sender_id__in=user_ids) | Q(receiver_id__in=user_ids),
        status=Friendship.Status.ACCEPTED,
    ).values_list("sender_id", "receiver_id")

    friends_by_id = {uid: set() for uid in user_ids}
    for sender_id, receiver_id in friend_edges:
        if sender_id in friends_by_id:
            friends_by_id[sender_id].add(receiver_id)
        if receiver_id in friends_by_id:
            friends_by_id[receiver_id].add(sender_id)

    all_mutual_ids = set()
    for uid in user_ids:
        all_mutual_ids |= (my_friend_ids & friends_by_id.get(uid, set()))
    username_by_id = dict(
        User.objects.filter(pk__in=all_mutual_ids).values_list("id", "username")
    )

    results = []
    for user in users:
        mutual_ids = sorted(
            my_friend_ids & friends_by_id.get(user.pk, set()),
            key=lambda uid: username_by_id.get(uid, "").lower(),
        )
        is_friend = user.pk in my_friend_ids
        is_online = None
        if is_friend:
            last_seen = getattr(user, "last_seen", None)
            is_online = bool(
                getattr(user, "is_online", False)
                and last_seen
                and last_seen >= timezone.now() - timedelta(seconds=90)
            )
        results.append(
            {
                "id": user.pk,
                "username": user.username,
                "is_online": is_online,
                "mutual_count": len(mutual_ids),
                "mutual_friends": [
                    {"id": uid, "username": username_by_id.get(uid, "")}
                    for uid in mutual_ids
                ],
            }
        )

    return Response(results)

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
        return Response({"error": gettext("Invalid receiver_id")}, status=400)

    receiver = User.objects.filter(pk=receiver_id).first()
    if receiver is None:
        return Response({"error": gettext("User not found")}, status=404)
    if receiver.pk == request.user.pk:
        return Response({"error": gettext("You cannot add yourself")}, status=400)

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
                _notify_friend(
                    receiver,
                    request.user,
                    Notification.EventType.FRIEND_REQUEST_ACCEPTED,
                    f"{request.user.username} accepted your friend request.",
                )
                transaction.on_commit(
                    lambda: _broadcast_friends_changed(request.user.pk, receiver.pk)
                )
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
                    _notify_friend(
                        receiver,
                        request.user,
                        Notification.EventType.FRIEND_REQUEST,
                        f"{request.user.username} sent you a friend request.",
                    )
                    transaction.on_commit(
                        lambda: _broadcast_friends_changed(request.user.pk, receiver.pk)
                    )
                    return Response(FriendshipSerializer(existing).data, status=201)
                return Response({"error": gettext("Friend request already exists")}, status=409)
            # hna ila ma kanch chi wahed msift liya demmande o ana bghit nsifto lih daba
            #  ghadi ncreate lih had demmande
            friendship = Friendship.objects.create(sender=request.user, receiver=receiver)
            _notify_friend(
                receiver,
                request.user,
                Notification.EventType.FRIEND_REQUEST,
                f"{request.user.username} sent you a friend request.",
            )
    except IntegrityError: #Exception  jaya Django Database layer
        return Response({"error": gettext("Friend request already exists")}, status=409)

    transaction.on_commit(
        lambda: _broadcast_friends_changed(request.user.pk, receiver.pk)
    )
    # ila kolchi mzyan ghadi n3awd n9ra had row li createit bach nreturnih l user  raj3o resultat Frontend
    return Response(FriendshipSerializer(friendship).data, status=201)

def _change_request(request, request_id, new_status):
    friendship = Friendship.objects.filter(
        pk=request_id, receiver=request.user, status=Friendship.Status.PENDING
    ).select_related("sender", "receiver").first()
    if friendship is None:
        return Response({"error": gettext("Friend request not found")}, status=404)
    friendship.status = new_status
    friendship.save(update_fields=["status", "updated_at"])
    accepted = new_status == Friendship.Status.ACCEPTED
    event_type = (
        Notification.EventType.FRIEND_REQUEST_ACCEPTED
        if accepted
        else Notification.EventType.FRIEND_REQUEST_REJECTED
    )
    action = "accepted" if accepted else "declined"
    _notify_friend(
        friendship.sender,
        request.user,
        event_type,
        f"{request.user.username} {action} your friend request.",
    )
    transaction.on_commit(
        lambda: _broadcast_friends_changed(friendship.sender_id, friendship.receiver_id)
    )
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
        return Response({"error": gettext("Invalid friend_id")}, status=400)
    if friend_id == request.user.pk:
        return Response({"error": gettext("You cannot remove yourself")}, status=400)
    friendship = Friendship.objects.filter(
        Q(sender=request.user, receiver_id=friend_id)
        | Q(sender_id=friend_id, receiver=request.user),
        status=Friendship.Status.ACCEPTED,
    ).select_related("sender", "receiver").first()
    if friendship is None:
        return Response({"error": gettext("Friendship not found")}, status=404)
    friend = friendship.receiver if friendship.sender_id == request.user.pk else friendship.sender
    friendship.delete()
    _notify_friend(
        friend,
        request.user,
        Notification.EventType.FRIEND_REMOVED,
        f"{request.user.username} removed you as a friend.",
    )
    transaction.on_commit(
        lambda: _broadcast_friends_changed(request.user.pk, friend_id)
    )
    return Response({"message": gettext("Friend removed successfully")})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def cancel_friend_request(request, request_id):
    friendship = Friendship.objects.filter(pk=request_id, sender=request.user,status=Friendship.Status.PENDING).first()
    if friendship is None:
        return Response(
            {"error": gettext("Pending friend request not found")}, status=404)
    sender_id = friendship.sender_id
    receiver_id = friendship.receiver_id
    friendship.delete()
    _notify_friend(
        friendship.receiver,
        request.user,
        Notification.EventType.FRIEND_REQUEST_CANCELLED,
        f"{request.user.username} cancelled a friend request.",
    )
    transaction.on_commit(
        lambda: _broadcast_friends_changed(sender_id, receiver_id)
    )
    return Response({"message": gettext("Friend request cancelled successfully")})


def _accepted_friend_ids(user_id):
    rows = Friendship.objects.filter(
        Q(sender_id=user_id) | Q(receiver_id=user_id),
        status=Friendship.Status.ACCEPTED,
    ).values_list("sender_id", "receiver_id")
    return {
        receiver_id if sender_id == user_id else sender_id
        for sender_id, receiver_id in rows
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_user_friends(request, user_id):
    target_user = get_object_or_404(User, pk=user_id)
    my_friend_ids = _accepted_friend_ids(request.user.pk)
    target_friend_ids = _accepted_friend_ids(target_user.pk)
    mutual_with_target = len(my_friend_ids & target_friend_ids)

    target_friends = (
        User.objects.filter(pk__in=target_friend_ids)
        .select_related("profile")
        .order_by("username")
    )

    friend_edges = Friendship.objects.filter(
        Q(sender_id__in=target_friend_ids) | Q(receiver_id__in=target_friend_ids),
        status=Friendship.Status.ACCEPTED,
    ).values_list("sender_id", "receiver_id")

    friends_by_id = {fid: set() for fid in target_friend_ids}
    for sender_id, receiver_id in friend_edges:
        if sender_id in friends_by_id:
            friends_by_id[sender_id].add(receiver_id)
        if receiver_id in friends_by_id:
            friends_by_id[receiver_id].add(sender_id)

    results = []
    for friend in target_friends:
        profile = getattr(friend, "profile", None)
        avatar_url = None
        if profile and profile.avatar:
            avatar_url = request.build_absolute_uri(profile.avatar.url)
        mutual_count = len(my_friend_ids & friends_by_id.get(friend.pk, set()))
        is_online = None
        if friend.pk in my_friend_ids:
            last_seen = getattr(friend, "last_seen", None)
            is_online = bool(
                getattr(friend, "is_online", False)
                and last_seen
                and last_seen >= timezone.now() - timedelta(seconds=90)
            )
        results.append(
            {
                "id": friend.pk,
                "username": friend.username,
                "avatar": avatar_url,
                "is_online": is_online,
                "mutual_count": mutual_count,
            }
        )

    return Response(
        {
            "user_id": target_user.pk,
            "friends_count": len(results),
            "mutual_count": mutual_with_target,
            "friends": results,
        }
    )
