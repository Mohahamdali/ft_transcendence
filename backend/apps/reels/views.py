import uuid

from django.db import transaction
from django.db.models import Count, Exists, IntegerField, OuterRef, Subquery
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.utils.translation import gettext
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from apps.chat.services import chat_block_status
from apps.core.images import delete_files
from apps.notifications.models import Notification
from apps.notifications.services import create_notification

from .models import Reel, ReelComment, ReelLike, ReelView

MAX_VIDEO_BYTES = 50 * 1024 * 1024
MP4_BRANDS = {b"isom", b"iso2", b"iso4", b"iso5", b"iso6", b"mp41", b"mp42", b"avc1", b"M4V ", b"MSNV", b"dash"}
PAGE_SIZE = 6
COMMENTS_PAGE_SIZE = 30


class UploadThrottle(UserRateThrottle):
    scope = "reel_upload"
    rate = "20/hour"


class CommentThrottle(UserRateThrottle):
    scope = "reel_comment"
    rate = "30/minute"


class PostOnlyThrottleMixin:
    post_throttle = None

    def get_throttles(self):
        return [self.post_throttle()] if self.request.method == "POST" else []


def video_extension(upload):
    """The type comes from the content, never from the browser. None when it is not a video we accept."""
    upload.seek(0)
    head = upload.read(64)
    upload.seek(0)
    if head[4:8] == b"ftyp":
        # The same container also holds HEIC/AVIF pictures, M4A sound and QuickTime films.
        return ".mp4" if head[8:12] in MP4_BRANDS else None
    if head.startswith(b"\x1a\x45\xdf\xa3") and b"webm" in head:
        return ".webm"
    return None


def user_data(user):
    profile = getattr(user, "profile", None)
    return {
        "id": user.pk,
        "username": user.username,
        "avatar": profile.avatar.url if profile and profile.avatar else None,
    }


def count_of(model):
    rows = model.objects.filter(reel=OuterRef("pk")).order_by().values("reel").annotate(total=Count("pk"))
    return Coalesce(Subquery(rows.values("total"), output_field=IntegerField()), 0)


def reels_for(user):
    """Reels this person may see: everyone's, except across a block."""
    _, _, hidden = chat_block_status(user)
    return (
        Reel.objects.select_related("author__profile")
        .exclude(author__in=hidden)
        .annotate(
            likes_count=count_of(ReelLike),
            comments_count=count_of(ReelComment),
            views_count=count_of(ReelView),
            liked=Exists(ReelLike.objects.filter(reel=OuterRef("pk"), user=user)),
        )
    )


def reel_data(reel):
    return {
        "id": reel.pk,
        "video": reel.video.url,
        "caption": reel.caption,
        "created_at": reel.created_at,
        "author": user_data(reel.author),
        "likes_count": reel.likes_count,
        "comments_count": reel.comments_count,
        "views_count": reel.views_count,
        "liked": reel.liked,
    }


def comment_data(comment):
    return {
        "id": comment.pk,
        "content": comment.content,
        "created_at": comment.created_at,
        "user": user_data(comment.user),
    }


class PageSerializer(serializers.Serializer):
    before = serializers.IntegerField(required=False, min_value=1, max_value=2**63 - 1)
    author = serializers.IntegerField(required=False, min_value=1, max_value=2**63 - 1)


class CaptionSerializer(serializers.Serializer):
    caption = serializers.CharField(required=False, allow_blank=True, max_length=300, default="")


class CommentSerializer(serializers.Serializer):
    content = serializers.CharField(max_length=500)


def page_of(request, rows, size):
    """Newest first. `next` is the value to send as `before` for the following page, or null."""
    query = PageSerializer(data=request.query_params)
    query.is_valid(raise_exception=True)
    if "before" in query.validated_data:
        rows = rows.filter(pk__lt=query.validated_data["before"])
    if "author" in query.validated_data and rows.model is Reel:
        rows = rows.filter(author_id=query.validated_data["author"])
    found = list(rows.order_by("-pk")[: size + 1])
    return found[:size], found[size - 1].pk if len(found) > size else None


def notify(reel, actor, event_type, message):
    create_notification(
        recipient=reel.author, actor=actor, event_type=event_type, message=message, target_url=f"/reels/{reel.pk}"
    )


class ReelListView(PostOnlyThrottleMixin, APIView):
    post_throttle = UploadThrottle

    def get(self, request):
        reels, next_before = page_of(request, reels_for(request.user), PAGE_SIZE)
        return Response({"results": [reel_data(reel) for reel in reels], "next": next_before})

    def post(self, request):
        serializer = CaptionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        upload = request.FILES.get("video")
        if upload is None:
            return Response({"error": gettext("Choose a video.")}, status=status.HTTP_400_BAD_REQUEST)
        if upload.size > MAX_VIDEO_BYTES:
            return Response({"error": gettext("Videos can be up to 50 MB.")}, status=status.HTTP_400_BAD_REQUEST)
        extension = video_extension(upload)
        if extension is None:
            return Response({"error": gettext("Use an MP4 or WebM video.")}, status=status.HTTP_400_BAD_REQUEST)
        upload.name = f"{uuid.uuid4().hex}{extension}"
        reel = Reel.objects.create(author=request.user, video=upload, caption=serializer.validated_data["caption"])
        return Response(reel_data(reels_for(request.user).get(pk=reel.pk)), status=status.HTTP_201_CREATED)


class ReelDetailView(APIView):
    def get(self, request, pk):
        return Response(reel_data(get_object_or_404(reels_for(request.user), pk=pk)))

    def delete(self, request, pk):
        reel = get_object_or_404(Reel, pk=pk)
        if reel.author_id != request.user.pk:
            raise PermissionDenied(gettext("You are not the owner."))
        files = [(reel.video.storage, reel.video.name)]
        reel.delete()
        delete_files(files)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ReelLikeView(APIView):
    def answer(self, request, pk):
        reel = reels_for(request.user).get(pk=pk)
        return Response({"liked": reel.liked, "likes_count": reel.likes_count})

    def post(self, request, pk):
        reel = get_object_or_404(reels_for(request.user), pk=pk)
        with transaction.atomic():
            _, created = ReelLike.objects.get_or_create(reel=reel, user=request.user)
            url = f"/reels/{reel.pk}"
            # Liking, unliking and liking again must not send a second notification.
            already_told = Notification.objects.filter(
                recipient=reel.author, actor=request.user,
                event_type=Notification.EventType.REEL_LIKED, target_url=url,
            ).exists()
            if created and not already_told:
                notify(reel, request.user, Notification.EventType.REEL_LIKED, f"{request.user.username} liked your reel.")
        return self.answer(request, pk)

    def delete(self, request, pk):
        reel = get_object_or_404(reels_for(request.user), pk=pk)
        ReelLike.objects.filter(reel=reel, user=request.user).delete()
        return self.answer(request, pk)


class ReelWatchView(APIView):
    def post(self, request, pk):
        reel = get_object_or_404(reels_for(request.user), pk=pk)
        ReelView.objects.get_or_create(reel=reel, user=request.user)
        return Response({"views_count": reel.views.count()})


class ReelCommentsView(PostOnlyThrottleMixin, APIView):
    post_throttle = CommentThrottle

    def get(self, request, pk):
        reel = get_object_or_404(reels_for(request.user), pk=pk)
        _, _, hidden = chat_block_status(request.user)
        comments = reel.comments.select_related("user__profile").exclude(user__in=hidden)
        found, next_before = page_of(request, comments, COMMENTS_PAGE_SIZE)
        return Response({"results": [comment_data(comment) for comment in found], "next": next_before})

    def post(self, request, pk):
        reel = get_object_or_404(reels_for(request.user), pk=pk)
        serializer = CommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            comment = reel.comments.create(user=request.user, content=serializer.validated_data["content"])
            notify(
                reel, request.user, Notification.EventType.REEL_COMMENTED,
                f"{request.user.username} commented on your reel.",
            )
        return Response(comment_data(comment), status=status.HTTP_201_CREATED)


class ReelCommentDetailView(APIView):
    def delete(self, request, pk):
        comment = get_object_or_404(ReelComment.objects.select_related("reel"), pk=pk)
        if request.user.pk not in (comment.user_id, comment.reel.author_id):
            raise PermissionDenied(gettext("You are not the owner."))
        comment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
