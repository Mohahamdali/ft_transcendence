from django.urls import path
from .views import (
    ChatBlockView,
    ChatContactsListView,
    ConversationListCreateView,
    MessageListView,
    UserSearchView,
)

urlpatterns = [
    path("contacts/", ChatContactsListView.as_view(), name="chat_contacts"),
    path("users/search/", UserSearchView.as_view(), name="chat_user_search"),
    path("conversations/", ConversationListCreateView.as_view(), name="chat_conversations"),
    path("messages/<str:room_name>/", MessageListView.as_view(), name="chat_messages"),
    path("blocks/<int:user_id>/", ChatBlockView.as_view(), name="chat_block"),
]
