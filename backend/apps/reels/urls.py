from django.urls import path

from . import views

urlpatterns = [
    path("", views.ReelListView.as_view(), name="reels"),
    path("<int:pk>/", views.ReelDetailView.as_view(), name="reel"),
    path("<int:pk>/like/", views.ReelLikeView.as_view(), name="reel-like"),
    path("<int:pk>/view/", views.ReelWatchView.as_view(), name="reel-view"),
    path("<int:pk>/comments/", views.ReelCommentsView.as_view(), name="reel-comments"),
    path("comments/<int:pk>/", views.ReelCommentDetailView.as_view(), name="reel-comment"),
]
