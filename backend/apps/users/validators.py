
from django.contrib.auth import get_user_model
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError
from django.contrib.auth.password_validation import validate_password
from django.core.validators import validate_email


def validate_user_email(email):
    if not isinstance(email, str) or not email.strip():
        raise ValueError("Email is required")

    email = email.strip().lower()

    if len(email) > 254:
        raise ValueError("Email is too long")

    try:
        validate_email(email)
    except ValidationError:
        raise ValueError("Invalid email format")

    return email


def validate_username(username):
    username_validator = UnicodeUsernameValidator()
    if not isinstance(username, str):
        raise ValueError("Username must be a string")

    if not username.strip():
        raise ValueError("Username cannot be empty")

    if len(username) > 150:
        raise ValueError("Username is too long")

    if "@" in username:
        raise ValueError("Username cannot contain @")

    try:
        username_validator(username)
    except ValidationError:
        raise ValueError("Username contains invalid characters")


def validate_user_password(password, username=None, email=None):
    if not isinstance(password, str):
        raise ValueError("Password must be a string")
    if not password:
        raise ValueError("Password cannot be empty")
    user = get_user_model()(username=username or "", email=email or "")
    try:
        validate_password(password, user)
    except ValidationError as e:
        raise ValueError(" ".join(e.messages))
