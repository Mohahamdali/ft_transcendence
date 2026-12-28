import os

from django.core.asgi import get_asgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django_asgi_app = get_asgi_application()

from channels.auth import AuthMiddlewareStack
from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import AllowedHostsOriginValidator

from apps.core.routing import websocket_urlpatterns as core_urlpatterns
from apps.calls.routing import websocket_urlpatterns as call_urlpatterns
from apps.chat.routing import websocket_urlpatterns as chat_urlpatterns
from apps.games.routing import websocket_urlpatterns as game_urlpatterns
from apps.notifications.routing import websocket_urlpatterns as notification_urlpatterns

websocket_urlpatterns = (
    core_urlpatterns + chat_urlpatterns + notification_urlpatterns + call_urlpatterns + game_urlpatterns
)

application = ProtocolTypeRouter(
    {
        'http': django_asgi_app,
        'websocket': AllowedHostsOriginValidator(
            AuthMiddlewareStack(URLRouter(websocket_urlpatterns))
        ),
    }
)
