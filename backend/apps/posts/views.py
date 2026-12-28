import os
import logging
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import models, transaction
from django.db.models import Count
from django.shortcuts import get_object_or_404
from django.contrib.auth import get_user_model
from django.utils.translation import gettext
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from apps.notifications.models import Notification
from apps.notifications.services import create_notification
from apps.friends.models import Friendship
from apps.groups.models import Group, Membership
from apps.groups.services import is_member
from .models import Comment, CommentLike, Like, Post, PostAttachment, SavedPost
from .serializers import (
    ALLOWED_ATTACHMENT_EXTENSIONS,
    ALLOWED_ATTACHMENT_TYPES,
    MAX_ATTACHMENTS_PER_POST,
    MAX_ATTACHMENT_SIZE,
    attachment_format_is_valid,
    CommentSerializer,
    PostAttachmentSerializer,
    PostSerializer,
)

User = get_user_model()
logger = logging.getLogger(__name__)

ALLOWED_TRANSLATE_LANGS = {"fr", "en", "ar"}
MAX_TRANSLATE_CHARS = 5000


class TranslateThrottle(UserRateThrottle):
    scope = "translate"
    rate = "20/min"


def publish_post_reaction(post_id, user_id, reaction, reaction_counts):
    try:
        channel_layer = get_channel_layer()
        if channel_layer is not None:
            async_to_sync(channel_layer.group_send)(
                "profile_updates",
                {
                    "type": "post_reaction",
                    "post_id": post_id,
                    "user_id": user_id,
                    "reaction": reaction,
                    "reaction_counts": reaction_counts,
                },
            )
    except Exception:
        logger.exception("Could not broadcast reaction update for post %s", post_id)


def accepted_friend_ids(user):
    pairs = Friendship.objects.filter(status=Friendship.Status.ACCEPTED,).filter(models.Q(sender=user) | models.Q(receiver=user)).values_list("sender_id", "receiver_id")
    return {receiver_id if sender_id == user.pk else sender_id for sender_id, receiver_id in pairs}


class PostsPagination(PageNumberPagination):
    page_size = 10


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def posts_list(request):
    if request.method == "GET":
        queryset = Post.objects.visible_to(request.user).select_related("author__profile", "group").order_by( "-created_at")
        author_id = request.query_params.get("author")
        if author_id is not None and author_id != "":
            try:
                author_pk = int(author_id)
            except (TypeError, ValueError):
                return Response({"author": gettext("Invalid author id.")}, status=status.HTTP_400_BAD_REQUEST,)
            queryset = queryset.filter(author_id=author_pk)

        group_id = request.query_params.get("group")
        if group_id:
            if not group_id.isdigit() or len(group_id) > 18:
                return Response({"group": gettext("Group not found.")}, status=status.HTTP_400_BAD_REQUEST,)
            queryset = queryset.filter(group_id=int(group_id))
        elif author_id in (None, "") and request.query_params.get("feed") != "saved":
            queryset = queryset.in_feed_of(request.user)

        feed = request.query_params.get("feed") or "all"
        if feed == "friends":
            queryset = queryset.filter(author_id__in=accepted_friend_ids(request.user) | {request.user.pk})
        elif feed == "saved":
            queryset = queryset.filter(saves__user=request.user).order_by("-saves__created_at", "-pk")
        elif feed != "all":
            return Response({"feed": gettext("Choose all, friends or saved.")}, status=status.HTTP_400_BAD_REQUEST,)

        paginator = PostsPagination()
        posts = paginator.paginate_queryset(queryset, request,)
        serializer = PostSerializer(posts, many=True, context={"request": request},)
        return paginator.get_paginated_response(serializer.data)

    attachments = request.FILES.getlist("attachments")
    content = request.data.get("content", "").strip()

    group = None
    if request.data.get("group"):
        group = Group.objects.filter(pk=request.data["group"]).first() if str(request.data["group"]).isdigit() else None
        if group is None or not is_member(group.pk, request.user):
            return Response({"group": gettext("Join the group before posting in it.")}, status=status.HTTP_403_FORBIDDEN,)

    if not content and not attachments:
        return Response({"content": gettext("Post must contain text or at least one attachment.")}, status=status.HTTP_400_BAD_REQUEST,)

    if len(attachments) > MAX_ATTACHMENTS_PER_POST:
        return Response({"attachments": gettext("A post supports up to 10 files.")}, status=status.HTTP_400_BAD_REQUEST,)

    for uploaded_file in attachments:
        extension = os.path.splitext(uploaded_file.name)[1].lower()
        if ( uploaded_file.content_type not in ALLOWED_ATTACHMENT_TYPES or extension not in ALLOWED_ATTACHMENT_EXTENSIONS):
            return Response({"attachments": ( gettext("Only JPEG, PNG, GIF, WebP images and PDF files are allowed."))}, status=status.HTTP_400_BAD_REQUEST,)

        if uploaded_file.size > MAX_ATTACHMENT_SIZE:
            return Response({"attachments": gettext("Each file must be 5 MB or smaller.")}, status=status.HTTP_400_BAD_REQUEST,)
        if not attachment_format_is_valid(uploaded_file):
            return Response({"attachments": gettext("Only JPEG, PNG, GIF, WebP images and PDF files are allowed.")}, status=status.HTTP_400_BAD_REQUEST,)

    serializer = PostSerializer(data={"content": content}, context={"request": request},)
    serializer.is_valid(raise_exception=True)

    with transaction.atomic():
        post = serializer.save(author=request.user, group=group)
        for uploaded_file in attachments:
            post.attachments.create(file=uploaded_file, file_name=uploaded_file.name, file_type=uploaded_file.content_type, file_size=uploaded_file.size,)

        recipients = User.objects.filter(pk__in=accepted_friend_ids(request.user))
        if group is not None:
            recipients = recipients.filter(group_memberships__in=group.memberships.exclude(role=Membership.Role.PENDING))
        for recipient in recipients:
            create_notification(recipient=recipient, actor=request.user, event_type=Notification.EventType.POST_CREATED, message=f"{request.user.username} created a post.", target_url=f"/posts/{post.pk}",)

    return Response( PostSerializer(post, context={"request": request}).data, status=status.HTTP_201_CREATED,)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@transaction.atomic
def post_like_toggle(request, pk):
    try:
        post = Post.objects.visible_to(request.user).select_for_update(of=("self",)).get(pk=pk)
    except Post.DoesNotExist:
        return Response({"error": gettext("Post not found.")}, status=status.HTTP_404_NOT_FOUND,)

    reaction = request.data.get("reaction", Like.Reaction.LIKED)
    if reaction is not None and reaction not in Like.Reaction.values:
        return Response({"reaction": gettext("Choose liked, haha, sad, angry, or null.")}, status=status.HTTP_400_BAD_REQUEST,)

    like = Like.objects.filter(user=request.user, post=post).first()
    previous_reaction = like.reaction if like else None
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

    if current_reaction is None:
        event_type = Notification.EventType.POST_UNLIKED
        message = f"{request.user.username} removed a reaction from your post."
    else:
        event_type = (
            Notification.EventType.POST_REACTION_UPDATED
            if previous_reaction is not None
            else Notification.EventType.POST_LIKED
        )
        message = f"{request.user.username} reacted to your post."
    if post.author_id != request.user.pk:
        create_notification(recipient=post.author, actor=request.user, event_type=event_type, message=message, target_url=f"/posts/{post.pk}",)

    reaction_counts = {reaction: 0 for reaction in Like.Reaction.values}
    for item in post.likes.values("reaction").annotate(count=Count("id")):
        reaction_counts[item["reaction"]] = item["count"]
    # This update goes to everyone online, so private group activity is left out.
    if post.group_id is None or post.group.privacy == Group.Privacy.PUBLIC:
        transaction.on_commit(lambda: publish_post_reaction( post.pk, request.user.pk, current_reaction, reaction_counts))

    return Response({ "reaction": current_reaction, "reaction_counts": reaction_counts,}, status=status.HTTP_200_OK,)


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def post_comments(request, pk):
    try:
        post = Post.objects.visible_to(request.user).get(pk=pk)
    except Post.DoesNotExist:
        return Response({"error": gettext("Post not found.")}, status=status.HTTP_404_NOT_FOUND,)

    if request.method == "GET":
        comments = post.comments.select_related("user__profile").prefetch_related("likes").order_by("created_at", "pk")
        return Response(CommentSerializer(comments, many=True, context={"request": request},).data)

    serializer = CommentSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    replied_to = None
    parent_id = request.data.get("parent")
    if parent_id is not None:
        try:
            replied_to = post.comments.select_related("user", "parent").get(pk=parent_id)
        except (Comment.DoesNotExist, TypeError, ValueError, OverflowError):
            return Response({"parent": gettext("Comment not found.")}, status=status.HTTP_400_BAD_REQUEST,)
    # Threads are one level deep: a reply to a reply joins the same thread.
    parent = (replied_to.parent or replied_to) if replied_to else None
    comment = serializer.save(user=request.user, post=post, parent=parent)
    if replied_to is not None:
        create_notification(recipient=replied_to.user, actor=request.user, event_type=Notification.EventType.COMMENT_REPLIED, message=f"{request.user.username} replied to your comment.", target_url=f"/posts/{post.pk}",)
    if replied_to is None or replied_to.user_id != post.author_id:
        create_notification(recipient=post.author, actor=request.user, event_type=Notification.EventType.COMMENT_CREATED, message=f"{request.user.username} commented on your post.", target_url=f"/posts/{post.pk}",)
    return Response(CommentSerializer(comment, context={"request": request}).data, status=status.HTTP_201_CREATED,)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def comment_detail(request, pk, comment_id):
    try:
        comment = Comment.objects.get(pk=comment_id, post_id=pk)
    except Comment.DoesNotExist:
        return Response({"error": gettext("Comment not found.")}, status=status.HTTP_404_NOT_FOUND,)

    if comment.user != request.user:
        return Response( {"error": gettext("You cannot delete this comment.")}, status=status.HTTP_403_FORBIDDEN,)

    post_author = comment.post.author
    comment.delete()
    create_notification(recipient=post_author, actor=request.user, event_type=Notification.EventType.COMMENT_DELETED, message=f"{request.user.username} deleted a comment on your post.", target_url=f"/posts/{pk}",)

    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST", "DELETE"])
@permission_classes([IsAuthenticated])
def comment_like(request, pk, comment_id):
    comment = get_object_or_404(Comment.objects.select_related("user").filter(post__in=Post.objects.visible_to(request.user)), pk=comment_id, post_id=pk)
    if request.method == "POST":
        _, created = CommentLike.objects.get_or_create(user=request.user, comment=comment)
        if created:
            create_notification(recipient=comment.user, actor=request.user, event_type=Notification.EventType.COMMENT_LIKED, message=f"{request.user.username} liked your comment.", target_url=f"/posts/{pk}",)
    else:
        CommentLike.objects.filter(user=request.user, comment=comment).delete()
    return Response({"is_liked": request.method == "POST", "like_count": comment.likes.count()})


@api_view(["POST", "DELETE"])
@permission_classes([IsAuthenticated])
def post_save(request, pk):
    post = get_object_or_404(Post.objects.visible_to(request.user), pk=pk)
    if request.method == "POST":
        SavedPost.objects.get_or_create(user=request.user, post=post)
    else:
        SavedPost.objects.filter(user=request.user, post=post).delete()
    return Response({"is_saved": request.method == "POST"})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def user_photos(request, user_id):
    get_object_or_404(User, pk=user_id)
    attachments = PostAttachment.objects.filter(post__in=Post.objects.visible_to(request.user), post__author_id=user_id, file_type__startswith="image/",).order_by("-created_at")
    serializer = PostAttachmentSerializer(attachments, many=True, context={"request": request},)
    return Response(serializer.data)


def _translate_with_mymemory(text, target_lang):
    import html
    import json
    import urllib.parse
    import urllib.request

    url = "https://api.mymemory.translated.net/get?" + urllib.parse.urlencode({"q": text, "langpair": f"autodetect|{target_lang}"})
    req = urllib.request.Request(url, headers={"User-Agent": "Connecta/1.0"})
    with urllib.request.urlopen(req, timeout=8) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    if str(payload.get("responseStatus")) != "200":
        raise ValueError("Fallback translation provider returned an error")

    response_data = payload.get("responseData") or {}
    translated_text = html.unescape(str(response_data.get("translatedText") or "")).strip()
    if not translated_text:
        raise ValueError("Fallback translation provider returned no text")

    source_lang = str(response_data.get("detectedLanguage") or "auto")
    return translated_text, source_lang


@api_view(["POST"])
@throttle_classes([TranslateThrottle])
@permission_classes([IsAuthenticated])
def post_translate(request, pk):
    import json
    import urllib.parse
    import urllib.request

    post = get_object_or_404(Post.objects.visible_to(request.user), pk=pk)
    text = (post.content or "").strip()
    if not text:
        return Response({"error": gettext("There is no text to translate.")}, status=400)
    text = text[:MAX_TRANSLATE_CHARS]

    raw_lang = str(request.data.get("target_lang") or "fr").strip().lower()
    target_lang = raw_lang.split("-")[0] or "fr"
    if target_lang not in ALLOWED_TRANSLATE_LANGS:
        return Response({"error": gettext("Unsupported language.")}, status=400)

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
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=8) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
            translated_parts = [part[0] for part in (payload[0] or []) if part and part[0]]
            translated_text = "".join(translated_parts)
            source_lang = payload[2] if len(payload) > 2 and isinstance(payload[2], str) else "auto"
            if not translated_text:
                raise ValueError("Primary translation provider returned no text")
        except Exception as primary_error:
            logger.warning(
                "Primary translation provider failed for post %s (%s); trying fallback",
                post.pk,
                type(primary_error).__name__,
            )
            translated_text, source_lang = _translate_with_mymemory(text, target_lang)

        if source_lang.split("-")[0].lower() == target_lang:
            return Response(
                {
                    "error": gettext("This post is already in the selected language."),
                    "source_lang": source_lang,
                    "target_lang": target_lang,
                    "same_language": True,
                },
                status=400,
            )

        return Response(
            {
                "translated_text": translated_text,
                "source_lang": source_lang,
                "target_lang": target_lang,
                "same_language": False,
            }
        )
    except Exception:
        return Response(
            {"error": gettext("Translation is temporarily unavailable.")},
            status=502,
        )