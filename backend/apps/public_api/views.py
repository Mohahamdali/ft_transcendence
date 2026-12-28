from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.translation import gettext
from rest_framework import status
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
    throttle_classes,
)
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.friends.models import Friendship
from apps.notifications.models import Notification
from apps.notifications.services import create_notification, notify_post_interactors
from apps.posts.models import Post
from apps.posts.serializers import PostSerializer
from apps.posts.views import PostsPagination
from apps.profiles.models import Profile
from apps.profiles.serializers import ProfileSerializer
from apps.users.permissions import check_owner

from .authentication import ApiKeyAuthentication
from .models import MAX_ACTIVE_KEYS, ApiKey
from .serializers import ApiKeySerializer
from .throttling import ApiKeyCreateThrottle, ApiKeyRateThrottle

PROFILE_FIELDS = ("bio", "location", "date_of_birth")

ENDPOINTS = [
    {"method": "GET", "path": "/api/public/v1/posts/", "description": "List posts, newest first. Query: page, author."},
    {"method": "POST", "path": "/api/public/v1/posts/", "description": "Create a text post. Body: {\"content\": \"...\"}."},
    {"method": "GET", "path": "/api/public/v1/posts/{id}/", "description": "Read one post."},
    {"method": "PUT", "path": "/api/public/v1/posts/{id}/", "description": "Replace the text of your post. Body: {\"content\": \"...\"}."},
    {"method": "DELETE", "path": "/api/public/v1/posts/{id}/", "description": "Delete your post and its files."},
    {"method": "GET", "path": "/api/public/v1/me/", "description": "Read your profile."},
    {"method": "PUT", "path": "/api/public/v1/me/", "description": "Update your bio, location and date_of_birth."},
    {"method": "GET", "path": "/api/public/v1/friends/", "description": "List your friends with their online status."},
]


def public_endpoint(methods):
    def decorate(view):
        view = throttle_classes([ApiKeyRateThrottle])(view)
        view = permission_classes([IsAuthenticated])(view)
        view = authentication_classes([ApiKeyAuthentication])(view)
        return api_view(methods)(view)
    return decorate


def accepted_friends(user):
    friendships = Friendship.objects.filter(
        Q(sender=user) | Q(receiver=user),
        status=Friendship.Status.ACCEPTED,
    ).select_related("sender", "receiver")
    return [f.receiver if f.sender_id == user.pk else f.sender for f in friendships]


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([ApiKeyRateThrottle])
def api_index(request):
    return Response({
        "name": "Connecta public API",
        "version": "v1",
        "authentication": "Send your key in the X-API-Key header. Create keys in Settings.",
        "rate_limit": "60 requests per minute per key.",
        "documentation": "docs/public-api.md",
        "endpoints": ENDPOINTS,
    })


@public_endpoint(["GET", "POST"])
def posts(request):
    if request.method == "GET":
        queryset = Post.objects.visible_to(request.user).select_related("author__profile", "group").order_by("-created_at")
        author = request.query_params.get("author")
        if author:
            if not author.isdigit():
                return Response({"author": gettext("Invalid author id.")}, status=status.HTTP_400_BAD_REQUEST)
            queryset = queryset.filter(author_id=int(author))
        paginator = PostsPagination()
        page = paginator.paginate_queryset(queryset, request)
        return paginator.get_paginated_response(PostSerializer(page, many=True, context={"request": request}).data)

    if not str(request.data.get("content", "")).strip():
        return Response(
            {"content": gettext("Post must contain text or at least one attachment.")},
            status=status.HTTP_400_BAD_REQUEST,
        )
    serializer = PostSerializer(data={"content": request.data.get("content")}, context={"request": request})
    serializer.is_valid(raise_exception=True)
    post = serializer.save(author=request.user)
    for friend in accepted_friends(request.user):
        create_notification(
            recipient=friend,
            actor=request.user,
            event_type=Notification.EventType.POST_CREATED,
            message=f"{request.user.username} created a post.",
            target_url=f"/posts/{post.pk}",
        )
    return Response(PostSerializer(post, context={"request": request}).data, status=status.HTTP_201_CREATED)


@public_endpoint(["GET", "PUT", "DELETE"])
def post_detail(request, pk):
    post = get_object_or_404(Post.objects.visible_to(request.user), pk=pk)
    if request.method == "GET":
        return Response(PostSerializer(post, context={"request": request}).data)

    check_owner(request, post)

    if request.method == "PUT":
        content = str(request.data.get("content", "")).strip()
        if not content and not post.attachments.exists():
            return Response(
                {"content": gettext("Post must contain text or at least one attachment.")},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = PostSerializer(post, data={"content": content}, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        notify_post_interactors(
            post=post,
            actor=request.user,
            event_type=Notification.EventType.POST_UPDATED,
            message=f"{request.user.username} updated a post.",
        )
        return Response(serializer.data)

    notify_post_interactors(
        post=post,
        actor=request.user,
        event_type=Notification.EventType.POST_DELETED,
        message=f"{request.user.username} deleted a post.",
    )
    files = [(a.file.storage, a.file.name) for a in post.attachments.all() if a.file]
    post.delete()
    for storage, name in files:
        try:
            storage.delete(name)
        except OSError:
            pass
    return Response(status=status.HTTP_204_NO_CONTENT)


@public_endpoint(["GET", "PUT"])
def me(request):
    profile, _ = Profile.objects.get_or_create(user=request.user)
    if request.method == "GET":
        return Response(ProfileSerializer(profile, context={"request": request}).data)

    data = {field: request.data[field] for field in PROFILE_FIELDS if field in request.data}
    if not data:
        return Response(
            {"error": gettext("Send at least one of: bio, location, date_of_birth.")},
            status=status.HTTP_400_BAD_REQUEST,
        )
    serializer = ProfileSerializer(profile, data=data, partial=True, context={"request": request})
    serializer.is_valid(raise_exception=True)
    serializer.save()
    for friend in accepted_friends(request.user):
        create_notification(
            recipient=friend,
            actor=request.user,
            event_type=Notification.EventType.PROFILE_UPDATED,
            message=f"{request.user.username} updated their profile.",
            target_url=f"/profile/{request.user.pk}",
        )
    return Response(serializer.data)


@public_endpoint(["GET"])
def friends(request):
    return Response([
        {"id": friend.pk, "username": friend.username, "is_online": friend.is_online}
        for friend in sorted(accepted_friends(request.user), key=lambda user: user.username.lower())
    ])


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def my_keys(request):
    if request.method == "GET":
        return Response(ApiKeySerializer(ApiKey.objects.filter(owner=request.user), many=True).data)

    throttle = ApiKeyCreateThrottle()
    if not throttle.allow_request(request, None):
        return Response(
            {"error": gettext("Too many keys created. Try again later.")},
            status=status.HTTP_429_TOO_MANY_REQUESTS,
            headers={"Retry-After": str(int(throttle.wait() or 60))},
        )
    name = str(request.data.get("name", "")).strip()
    if not name or len(name) > 50:
        return Response(
            {"error": gettext("Give the key a name of 1 to 50 characters.")},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if ApiKey.objects.filter(owner=request.user, revoked_at__isnull=True).count() >= MAX_ACTIVE_KEYS:
        return Response(
            {"error": gettext("You can have at most 5 active keys. Revoke one first.")},
            status=status.HTTP_400_BAD_REQUEST,
        )
    api_key, raw_key = ApiKey.issue(request.user, name)
    data = dict(ApiKeySerializer(api_key).data)
    data["key"] = raw_key
    return Response(data, status=status.HTTP_201_CREATED)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def revoke_key(request, pk):
    api_key = get_object_or_404(ApiKey, pk=pk, owner=request.user)
    if api_key.revoked_at is None:
        api_key.revoked_at = timezone.now()
        api_key.save(update_fields=["revoked_at"])
    return Response(status=status.HTTP_204_NO_CONTENT)
