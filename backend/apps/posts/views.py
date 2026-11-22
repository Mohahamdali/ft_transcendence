
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from .models import Post, Like, Comment
from .serializers import PostSerializer, CommentSerializer
from rest_framework.pagination import PageNumberPagination


class PostsPagination(PageNumberPagination):
    page_size = 10


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def posts_list(request):
    if request.method == "GET":
        posts = Post.objects.all().order_by("-created_at")

        paginator = PostsPagination()
        paginated_posts = paginator.paginate_queryset(posts, request)

        serializer = PostSerializer(
            paginated_posts,
            many=True,
            context={"request": request}
        )

        return paginator.get_paginated_response(serializer.data)

    serializer = PostSerializer(data=request.data)

    if serializer.is_valid():
        serializer.save(author=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    serializer = PostSerializer(data=request.data)

    if serializer.is_valid():
        serializer.save(author=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def post_like_toggle(request, pk):
    try:
        post = Post.objects.get(pk=pk)
    except Post.DoesNotExist:
        return Response(
            {"error": "Post not found."},
            status=status.HTTP_404_NOT_FOUND
        )

    like, created = Like.objects.get_or_create(
        user=request.user,
        post=post
    )

    if not created:
        like.delete()

    return Response(
        {
            "liked": created,
            "likes_count": post.likes.count()
        },
        status=status.HTTP_200_OK
    )


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def post_comments(request, pk):
    try:
        post = Post.objects.get(pk=pk)
    except Post.DoesNotExist:
        return Response(
            {"error": "Post not found."},
            status=status.HTTP_404_NOT_FOUND
        )

    if request.method == "GET":
        comments = Comment.objects.filter(
            post=post
        ).order_by("created_at")

        serializer = CommentSerializer(comments, many=True)

        return Response(serializer.data, status=status.HTTP_200_OK)

    serializer = CommentSerializer(data=request.data)

    if serializer.is_valid():
        serializer.save(user=request.user, post=post)

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST
    )


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def comment_detail(request, pk, comment_id):
    try:
        comment = Comment.objects.get(
            pk=comment_id,
            post_id=pk
        )
    except Comment.DoesNotExist:
        return Response(
            {"error": "Comment not found."},
            status=status.HTTP_404_NOT_FOUND
        )

    if comment.user != request.user:
        return Response(
            {"error": "You cannot delete this comment."},
            status=status.HTTP_403_FORBIDDEN
        )

    comment.delete()

    return Response(status=status.HTTP_204_NO_CONTENT)