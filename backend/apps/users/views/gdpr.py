import json
from smtplib import SMTPException

from django.contrib.auth import logout
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .emails import send_account_deleted_email, send_data_export_email


def _user_data(user):
    return {
        "exported_at": timezone.now().isoformat(),
        "account": {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "bio": user.bio,
            "date_joined": user.date_joined.isoformat(),
            "last_login": user.last_login.isoformat() if user.last_login else None,
            "email_verified": user.email_verified,
            "two_factor_enabled": user.two_factor_enabled,
            "linked_42_account": user.intra_id is not None,
        },
    }


@api_view(["POST"])
def export_my_data(request):
    data = _user_data(request.user)

    try:
        send_data_export_email(request.user)
    except (SMTPException, OSError):
        pass

    response = HttpResponse(json.dumps(data, indent=2), content_type="application/json")
    response["Content-Disposition"] = 'attachment; filename="my-data.json"'
    return response


@api_view(["POST"])
def delete_my_account(request):
    user = request.user
    data = request.data
    if not isinstance(data, dict):
        return Response({"error": "Expected a JSON object"}, status=400)

    if user.has_usable_password():
        password = data.get("password")
        if not isinstance(password, str) or not user.check_password(password):
            return Response({"error": "Wrong password"}, status=400)
    else:
        confirm = data.get("confirm")
        if confirm != user.username:
            return Response({"error": "Type your username to confirm"}, status=400)

    email, username = user.email, user.username
    user.delete()
    logout(request)

    try:
        send_account_deleted_email(email, username)
    except (SMTPException, OSError):
        pass

    return Response({"message": "Your account was deleted."}, status=200)