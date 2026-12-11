from smtplib import SMTPException

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError
from django.utils.translation import gettext
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from ..validators import (
    validate_username,
    validate_user_password,
    validate_user_email,
)
from .emails import send_verification_email

User = get_user_model()


@api_view(["POST"])
@permission_classes([AllowAny])
def register(request):
    data = request.data
    if not isinstance(data, dict):
        return Response(
            {"error": gettext("Expected a JSON object")},
            status=400
        )
    username = data.get("username")
    password = data.get("password")
    email = data.get("email")
    try:
        validate_username(username)
        email = validate_user_email(email)
        validate_user_password(password, username=username, email=email)
    except ValidationError as e:
        return Response(
            {"error": " ".join(e.messages)},
            status=400
        )
    except ValueError as e:
        return Response(
            {"error": str(e)},
            status=400
        )
    if User.objects.filter(username__iexact=username).exists():
        return Response(
            {"error": gettext("Username already exists")},status=409)
    if User.objects.filter(email__iexact=email).exists():
        return Response({"error": gettext("Email already exists")}, status=409)
    try:
        user = User.objects.create_user(
            username=username,
            password=password,
            email=email
        )
    except IntegrityError:
        return Response({"error": gettext("Username or email already exists")}, status=409)

    try:
        send_verification_email(user)
    except (SMTPException, OSError):
        pass

    return Response(
    {
        "message": gettext("User registered successfully"),
        "id": user.id,
        "username": user.username,
        "email": user.email,
    },
    status=201,
    )