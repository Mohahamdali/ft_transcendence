import mimetypes
import os
from urllib.parse import quote

from django.conf import settings
from django.core.exceptions import SuspiciousFileOperation
from django.db import connection
from django.http import Http404, HttpResponse
from django.utils._os import safe_join
from redis import Redis
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(['GET'])
@permission_classes([AllowAny])
def health(request):
    # Development-only diagnostic endpoint. Restrict details in production.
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
    content_type = mimetypes.guess_type(full_path)[0] or "application/octet-stream"
    response = HttpResponse(content_type=content_type)
    response["X-Accel-Redirect"] = f"/protected-media/{quote(relative_path)}"
    response["Cache-Control"] = "private, max-age=3600"
    return response
