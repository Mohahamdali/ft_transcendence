from django.core.mail import send_mail


def send_data_export_email(user):
    send_mail(
        subject="Your data was exported",
        message=(
            f"Hi {user.username},\n\n"
            "A copy of your personal data was just downloaded from your account.\n\n"
            "If this wasn't you, change your password right away."
        ),
        from_email=None,
        recipient_list=[user.email],
    )


def send_account_deleted_email(email, username):
    send_mail(
        subject="Your account was deleted",
        message=(
            f"Hi {username},\n\n"
            "Your account and your personal data were deleted.\n\n"
            "Goodbye!"
        ),
        from_email=None,
        recipient_list=[email],
    )