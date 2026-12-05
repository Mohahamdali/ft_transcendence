
from django.db import transaction
from django.db.models import Count
from django.shortcuts import get_object_or_404
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Comment, Like, Post, PostAttachment
from .serializers import (
    ALLOWED_ATTACHMENT_TYPES,
    MAX_ATTACHMENTS_PER_POST,
    MAX_ATTACHMENT_SIZE,
    CommentSerializer,
    PostAttachmentSerializer,
    PostSerializer,
)

User = get_user_model()


class PostsPagination(PageNumberPagination):
    page_size = 10


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def posts_list(request):
    if request.method == "GET":
        queryset = Post.objects.order_by("-created_at")
        author_id = request.query_params.get("author")
        if author_id is not None and author_id != "":
            try:
                author_pk = int(author_id)
            except (TypeError, ValueError):
                return Response(
                    {"author": "Invalid author id."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            queryset = queryset.filter(author_id=author_pk)

        paginator = PostsPagination()
        posts = paginator.paginate_queryset(
            queryset,
            request,
        )
        serializer = PostSerializer(
            posts,
            many=True,
            context={"request": request},
        )
        return paginator.get_paginated_response(serializer.data)

    attachments = request.FILES.getlist("attachments")
    content = request.data.get("content", "").strip()

    if not content and not attachments:
        return Response(
            {"content": "Post must contain text or at least one attachment."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if len(attachments) > MAX_ATTACHMENTS_PER_POST:
        return Response(
            {"attachments": "A post supports up to 10 files."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    for uploaded_file in attachments:
        if uploaded_file.content_type not in ALLOWED_ATTACHMENT_TYPES:
            return Response(
                {
                    "attachments": (
                        "Only JPEG, PNG, GIF, WebP images and PDF files are allowed."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if uploaded_file.size > MAX_ATTACHMENT_SIZE:
            return Response(
                {"attachments": "Each file must be 5 MB or smaller."},
                status=status.HTTP_400_BAD_REQUEST,
            )

    serializer = PostSerializer(
        data={"content": content},
        context={"request": request},
    )
    serializer.is_valid(raise_exception=True)

    with transaction.atomic():
        post = serializer.save(author=request.user)
        for uploaded_file in attachments:
            post.attachments.create(
                file=uploaded_file,
                file_name=uploaded_file.name,
                file_type=uploaded_file.content_type,
                file_size=uploaded_file.size,
            )

    return Response(
        PostSerializer(post, context={"request": request}).data,
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@transaction.atomic
def post_like_toggle(request, pk):
    try:
        post = Post.objects.select_for_update().get(pk=pk)
    except Post.DoesNotExist:
        return Response(
            {"error": "Post not found."},
            status=status.HTTP_404_NOT_FOUND,
        )

    reaction = request.data.get("reaction", Like.Reaction.LIKED)
    if reaction is not None and reaction not in Like.Reaction.values:
        return Response(
            {"reaction": "Choose liked, haha, sad, angry, or null."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    like = Like.objects.filter(user=request.user, post=post).first()
    if reaction is None or (like and like.reaction == reaction):
        if like is not None:
            like.delete()
        current_reaction = None
    elif like:
        like.reaction = reaction
        like.save(update_fields=["reaction"])
        current_reaction = reaction
    else:
        Like.objects.create(
            user=request.user,
            post=post,
            reaction=reaction,
        )
        current_reaction = reaction

    reaction_counts = {reaction: 0 for reaction in Like.Reaction.values}
    for item in post.likes.values("reaction").annotate(count=Count("id")):
        reaction_counts[item["reaction"]] = item["count"]

    return Response(
        {
            "reaction": current_reaction,
            "reaction_counts": reaction_counts,
        },
        status=status.HTTP_200_OK,
    )


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def post_comments(request, pk):
    try:
        post = Post.objects.get(pk=pk)
    except Post.DoesNotExist:
        return Response(
            {"error": "Post not found."},
            status=status.HTTP_404_NOT_FOUND,
        )

    if request.method == "GET":
        comments = post.comments.order_by("created_at")
        return Response(CommentSerializer(comments, many=True).data)

    serializer = CommentSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    serializer.save(user=request.user, post=post)
    return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def comment_detail(request, pk, comment_id):
    try:
        comment = Comment.objects.get(pk=comment_id, post_id=pk)
    except Comment.DoesNotExist:
        return Response(
            {"error": "Comment not found."},
            status=status.HTTP_404_NOT_FOUND,
        )

    if comment.user != request.user:
        return Response(
            {"error": "You cannot delete this comment."},
            status=status.HTTP_403_FORBIDDEN,
        )

    comment.delete()

    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def user_photos(request, user_id):
    get_object_or_404(User, pk=user_id)
    attachments = PostAttachment.objects.filter(
        post__author_id=user_id,
        file_type__startswith="image/",
    ).order_by("-created_at")
    serializer = PostAttachmentSerializer(
        attachments,
        many=True,
        context={"request": request},
    )
    return Response(serializer.data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def post_translate(request, pk):
    import json
    import urllib.parse
    import urllib.request

    post = get_object_or_404(Post, pk=pk)
    text = (post.content or "").strip()
    if not text:
        return Response({"error": "Aucun texte à traduire."}, status=400)

    raw_lang = str(request.data.get("target_lang") or "fr").strip().lower()
    target_lang = raw_lang.split("-")[0] or "fr"

    url = (
        "https://translate.googleapis.com/translate_a/single?"
        + urllib.parse.urlencode(
            {
                "client": "gtx",
                "sl": "auto",
                "tl": target_lang,
                "dt": "t",
                "q": text,
            }
        )
    )
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=8) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        translated_parts = [part[0] for part in (payload[0] or []) if part and part[0]]
        translated_text = "".join(translated_parts)
        source_lang = payload[2] if len(payload) > 2 and isinstance(payload[2], str) else "auto"
        return Response(
            {
                "translated_text": translated_text,
                "source_lang": source_lang,
                "target_lang": target_lang,
                "same_language": source_lang.split("-")[0].lower() == target_lang,
            }
        )
    except Exception:
        return Response(
            {"error": "La traduction est temporairement indisponible."},
            status=502,
        )