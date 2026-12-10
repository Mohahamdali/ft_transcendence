from django.shortcuts import get_object_or_404

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from apps.users.permissions import check_owner
from apps.notifications.models import Notification
from apps.notifications.services import notify_post_interactors
from .models import Post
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
    )
    files = [(attachment.file.storage, attachment.file.name) for attachment in post.attachments.all() if attachment.file]
    post.delete()
    for storage, name in files:
        try:
            storage.delete(name)
        except OSError:
            pass
    return Response(status=status.HTTP_204_NO_CONTENT)