from django.contrib.auth import authenticate, login
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(["POST"])
@permission_classes([AllowAny])
def login_view(request):
    data = request.data
    if not isinstance(data, dict):
        return Response({"error": "Expected a JSON object"}, status=400)

    username = data.get("username")
    password = data.get("password")

    if (
        not isinstance(username, str) or not username.strip()
        or not isinstance(password, str) or not password
    ):
        return Response({"error": "Invalid input"}, status=400)

    user = authenticate(request, username=username.strip(), password=password)
    if user is None:
        return Response({"error": "Invalid credentials"}, status=401)

    login(request, user)
    return Response(
        {
            "message": "Login successful",
            "id": user.id,
            "username": user.username,
            "email": user.email,
        },
        status=200,
    )