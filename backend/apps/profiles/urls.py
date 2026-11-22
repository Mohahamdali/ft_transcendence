from django.urls import path
from . import views


urlpatterns = [
    path("me/", views.my_profile, name="my-profile"),
    path("users/<int:user_id>/", views.user_profile, name="user-profile"),
]