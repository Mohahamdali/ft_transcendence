from django.contrib.auth.signals import user_logged_in, user_logged_out
from django.dispatch import receiver

from .models import UserSession
from .sessions import close_sockets, record_session


@receiver(user_logged_in)
def remember_login(sender, request, user, **kwargs):
    if request is not None:
        record_session(user, request)


@receiver(user_logged_out)
def forget_login(sender, request, user, **kwargs):
    key = request.session.session_key if request is not None else None
    if key:
        UserSession.objects.filter(session_key=key).delete()
        close_sockets(key)
