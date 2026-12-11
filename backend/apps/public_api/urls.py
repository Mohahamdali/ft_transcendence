from django.urls import path

from . import views

urlpatterns = [
    path("v1/", views.api_index, name="public-api-index"),
    path("v1/posts/", views.posts, name="public-api-posts"),
    path("v1/posts/<int:pk>/", views.post_detail, name="public-api-post-detail"),
    path("v1/me/", views.me, name="public-api-me"),
    path("v1/friends/", views.friends, name="public-api-friends"),
    path("keys/", views.my_keys, name="public-api-keys"),
    path("keys/<int:pk>/", views.revoke_key, name="public-api-key-revoke"),
]
