from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import  default_token_generator
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

#recive
# check
#find
#handle
# answer
User = get_user_model()

@api_view(["POST"])
@permission_classes ([AllowAny])
def password_reset_request(request) :
    email = request.data.get("email")
    if not isinstance(email,str) or not email.strip() :
        return Response({"error": "invalid input"}, status=400)
    email = email.strip()
    user = User.objects.filter(email=email).first()
    if user:
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        link = f"http://localhost:3000/reset-password?uid={uid}&token={token}"
        print("PASSWORD RESET LINK:", link)
    return Response(
        {"message": "If this email exists, a reset link was sent."},
        status=200,
    )