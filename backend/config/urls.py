from django.contrib import admin
from django.urls import path, re_path, include
from django.conf import settings
from apps.core.views import health, protected_media

urlpatterns = [
    path('api/health/', health, name='health'),
    path('admin/', admin.site.urls),
    path("api/users/",include("apps.users.urls")),
    path("api/posts/", include("apps.posts.urls")),
    path("api/chat/", include("apps.chat.urls")),
    path("api/friends/", include("apps.friends.urls")),
    path("api/profile/", include("apps.profiles.urls")),
    path("api/notifications/", include("apps.notifications.urls")),
    path("api/search/", include("apps.search.urls")),
    path("api/public/", include("apps.public_api.urls")),
    re_path(r"^media/(?P<path>.*)$", protected_media, name="protected-media"),
]
