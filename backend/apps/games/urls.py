from django.urls import path, re_path

from .views import GameActionView, GameDetailView, GameListView

urlpatterns = [
    path("", GameListView.as_view(), name="games"),
    path("<uuid:game_id>/", GameDetailView.as_view(), name="game"),
    re_path(
        r"^(?P<game_id>[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/(?P<action>move|accept|leave)/$",
        GameActionView.as_view(),
        name="game_action",
    ),
]
