import mimetypes
import os
from urllib.parse import quote

from django.conf import settings
from django.core.exceptions import SuspiciousFileOperation
from django.db import connection
from django.http import Http404, HttpResponse
from django.db.models import Q
from django.utils._os import safe_join
from django.utils.http import content_disposition_header
from redis import Redis
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.chat.models import Message
from apps.posts.models import Post, PostAttachment


@api_view(['GET'])
@permission_classes([AllowAny])
def health(request):
    with connection.cursor() as cursor:
        cursor.execute('SELECT 1')
    with Redis.from_url(settings.REDIS_URL) as redis:
        redis.ping()
    return Response({'status': 'ok', 'database': 'ok', 'redis': 'ok', 'version': '0.0.1'})


def protected_media(request, path):
    if not request.user.is_authenticated:
        return HttpResponse(status=401)
    try:
        full_path = safe_join(settings.MEDIA_ROOT, path)
    except SuspiciousFileOperation:
        raise Http404
    if not os.path.isfile(full_path):
        raise Http404
    relative_path = os.path.relpath(full_path, settings.MEDIA_ROOT).replace(os.sep, "/")
    # Chat files are private: only the people in the conversation may open them.
    download_name = None
    if relative_path.startswith("chat/"):
        message = Message.objects.filter(
            Q(audio=relative_path) | Q(attachment=relative_path), conversation__participants=request.user
        ).first()
        if message is None:
            raise Http404
        if message.attachment_kind == "file":
            download_name = message.attachment_name
    # Files of private group posts follow the same rule as the posts.
    if relative_path.startswith("posts/"):
        attachment = PostAttachment.objects.filter(file=relative_path).first()
        if attachment and not Post.objects.visible_to(request.user).filter(pk=attachment.post_id).exists():
            raise Http404
    content_type = mimetypes.guess_type(full_path)[0] or "application/octet-stream"
    response = HttpResponse(content_type=content_type)
    response["X-Accel-Redirect"] = f"/protected-media/{quote(relative_path)}"
    if download_name:
        response["Content-Disposition"] = content_disposition_header(True, download_name)
    response["Cache-Control"] = "private, max-age=3600"
    return response
