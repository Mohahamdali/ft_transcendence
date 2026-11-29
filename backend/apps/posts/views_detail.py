from django.shortcuts import get_object_or_404

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from apps.users.permissions import check_owner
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
        return Response(serializer.data)

    post.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)