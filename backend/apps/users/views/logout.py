
from django.contrib.auth import logout
from django.http import JsonResponse, HttpResponseNotAllowed
from django.utils.translation import gettext

from apps.core.presence import force_offline

def logout_view(request):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])

    user_id = request.user.pk if request.user.is_authenticated else None
    logout(request)
    if user_id is not None:
        force_offline(user_id)

    return JsonResponse(
        {"message": gettext("Logged out successfully")},
        status=200
    )