from django.urls import path

from . import views

urlpatterns = [
    path("", views.GroupListView.as_view(), name="groups"),
    path("<int:pk>/", views.GroupDetailView.as_view(), name="group"),
    path("<int:pk>/membership/", views.MyMembershipView.as_view(), name="group-membership"),
    path("<int:pk>/members/", views.MemberListView.as_view(), name="group-members"),
    path("<int:pk>/members/<int:user_id>/", views.MemberDetailView.as_view(), name="group-member"),
]
