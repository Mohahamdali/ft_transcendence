from django.shortcuts import get_object_or_404
from django.utils.translation import gettext

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from apps.users.permissions import check_owner
from apps.notifications.models import Notification
from apps.notifications.services import notify_post_interactors
from .models import Post, PostAttachment
from .serializers import PostSerializer


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated])
def post_detail(request, pk):
    post = get_object_or_404(Post, pk=pk)

    if request.method == "GET":
        return Response(
            PostSerializer(post, context={"request": request}).data
        )

    check_owner(request, post)

    if request.method == "PATCH":
        serializer = PostSerializer(
            post,
            data=request.data,
            partial=True,
            context={"request": request},
        )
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
        # The post is about to be removed, so point to the feed instead.
        target_url="/posts",
    )
    files = [(attachment.file.storage, attachment.file.name) for attachment in post.attachments.all() if attachment.file]
    post.delete()
    for storage, name in files:
        try:
            storage.delete(name)
        except OSError:
            pass
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def post_attachment_detail(request, pk, attachment_id):
    post = get_object_or_404(Post, pk=pk)
    check_owner(request, post)
    attachment = get_object_or_404(PostAttachment, pk=attachment_id, post=post)
    if not post.content.strip() and post.attachments.count() == 1:
        return Response(
            {"error": gettext("A post needs text or at least one attachment.")},
            status=status.HTTP_400_BAD_REQUEST,
        )
    storage, name = attachment.file.storage, attachment.file.name
    attachment.delete()
    if name:
        try:
            storage.delete(name)
        except OSError:
            pass
    notify_post_interactors(
        post=post,
        actor=request.user,
        event_type=Notification.EventType.POST_UPDATED,
        message=f"{request.user.username} updated a post.",
    )
    return Response(status=status.HTTP_204_NO_CONTENT)
