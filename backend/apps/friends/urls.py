from django.urls import path
from . import views

urlpatterns = [
    path("", views.get_friends, name="friends-list"),
    path("user/<int:user_id>/", views.get_user_friends, name="user-friends"),
    path("users/", views.get_users, name="friends-users"),
    path("requests/", views.get_friend_requests, name="friend-requests"),
    path("sent-requests/", views.get_sent_requests, name="sent-friend-requests"),
    path("send-request/", views.send_friend_request, name="send-friend-request"),
    path("accept-request/<int:request_id>/", views.accept_friend_request, name="accept-friend-request"),
    path("reject-request/<int:request_id>/", views.reject_friend_request, name="reject-friend-request"),
    path("remove/", views.remove_friend, name="remove-friend"),
    path("cancel-request/<int:request_id>/", views.cancel_friend_request, name="cancel-friend-request",
),
]
