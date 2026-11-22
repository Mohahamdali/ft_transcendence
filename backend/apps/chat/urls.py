from django.urls import path
from .views import ChatContactsListView, ConversationListCreateView, MessageListView

urlpatterns = [
    path("contacts/", ChatContactsListView.as_view(), name="chat_contacts"),
    path("conversations/", ConversationListCreateView.as_view(), name="chat_conversations"),
    path("messages/<str:room_name>/", MessageListView.as_view(), name="chat_messages"),
]
