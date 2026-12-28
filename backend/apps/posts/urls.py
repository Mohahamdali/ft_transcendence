from django.urls import path
from . import views
from .views_detail import post_attachment_detail, post_detail

urlpatterns = [
    path("", views.posts_list, name="posts-list"),
    path("users/<int:user_id>/photos/", views.user_photos, name="user-photos"),
    path("<int:pk>/", post_detail, name="post-detail"),
    path("<int:pk>/attachments/<int:attachment_id>/", post_attachment_detail, name="post-attachment-detail", ),
    path("<int:pk>/like/", views.post_like_toggle, name="post-like-toggle"),
    path("<int:pk>/translate/", views.post_translate, name="post-translate"),
    path("<int:pk>/comments/", views.post_comments, name="post-comments"),
    path( "<int:pk>/comments/<int:comment_id>/", views.comment_detail, name="comment-detail"),
    path("<int:pk>/comments/<int:comment_id>/like/", views.comment_like, name="comment-like"),
    path("<int:pk>/save/", views.post_save, name="post-save"),
]