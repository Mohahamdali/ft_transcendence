from django.http import JsonResponse
from django.views.decorators.http import require_GET
from django.utils.translation import gettext

@require_GET
def current_user(request):
    if not request.user.is_authenticated:
        return JsonResponse(
            {"error": gettext("Authentication required")},
            status=401
        )

    return JsonResponse(
        {
            "id": request.user.id,
            "username": request.user.username,
            "is_authenticated": True,
            "two_factor_enabled": request.user.two_factor_enabled,
        },
        status=200
    )


@require_GET
def current_session(request):
    if not request.user.is_authenticated:
        return JsonResponse({"is_authenticated": False}, status=200)
    return current_user(request)
