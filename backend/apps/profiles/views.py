from datetime import timedelta

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.friends.models import Friendship
from apps.friends.services import are_friends, audience_allows
from apps.notifications.models import Notification
from apps.notifications.services import create_notification

from apps.posts.models import Post
from apps.users.models import UserSettings

from .models import Profile
from .serializers import ProfileSerializer


User = get_user_model()

@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def my_profile(request):
    profile, _ = Profile.objects.get_or_create(user=request.user)

    if request.method == "GET":
        if UserSettings.of(request.user.pk).show_online:
            User.objects.filter(pk=request.user.pk).update(
                is_online=True,
                last_seen=timezone.now(),
            )
        serializer = ProfileSerializer(
            profile,
            context={"request": request}
        )
        data = dict(serializer.data)
        data["is_online"] = True
        data["posts_count"] = request.user.posts.count()
        return Response(data)

    serializer = ProfileSerializer(
        profile,
        data=request.data,
        partial=True,
        context={"request": request}
    )

    if serializer.is_valid():
        serializer.save()
        friendships = Friendship.objects.filter(
            Q(sender=request.user) | Q(receiver=request.user),
            status=Friendship.Status.ACCEPTED,
        ).select_related("sender", "receiver")
        for friendship in friendships:
            friend = friendship.receiver if friendship.sender_id == request.user.pk else friendship.sender
            create_notification(
                recipient=friend,
                actor=request.user,
                event_type=Notification.EventType.PROFILE_UPDATED,
                message=f"{request.user.username} updated their profile.",
                target_url=f"/profile/{request.user.pk}",
            )
        channel_layer = get_channel_layer()
        if channel_layer is not None:
            async_to_sync(channel_layer.group_send)(
                "profile_updates",
                {
                    "type": "profile_updated",
                    "user_id": request.user.id,
                    "avatar": serializer.data.get("avatar"),
                },
            )
        return Response(serializer.data)

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def user_profile(request, user_id):
    user = get_object_or_404(User, pk=user_id)

    profile, _ = Profile.objects.get_or_create(user=user)

    serializer = ProfileSerializer(
        profile,
        context={"request": request}
    )
    data = dict(serializer.data)
    preferences = UserSettings.of(user.pk)
    if not audience_allows(preferences.details_privacy, user.pk, request.user.pk):
        data.update(date_of_birth=None, location="", details_hidden=True)
    data["posts_count"] = Post.objects.visible_to(request.user).filter(author=user).count()

    is_friend = are_friends(request.user.pk, user.pk)
    if is_friend:
        last_seen = getattr(user, "last_seen", None)
        data["is_online"] = bool(
            getattr(user, "is_online", False)
            and last_seen
            and last_seen >= timezone.now() - timedelta(seconds=90)
        )
    else:
        data["is_online"] = None

    return Response(data)
