from django.urls import path

from .consumers import PingConsumer, ProfileUpdatesConsumer

websocket_urlpatterns = [
    path('ws/ping/', PingConsumer.as_asgi()),
    path('ws/profile-updates/', ProfileUpdatesConsumer.as_asgi()),
]
