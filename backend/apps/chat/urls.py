from django.urls import path
from .groups import GroupDetailView, GroupListView, GroupMemberView
from .views import (
    AttachmentView,
    ChatBlockListView,
    ChatBlockView,
    ChatContactsListView,
    ConversationListCreateView,
    MessageListView,
    UserSearchView,
    VoiceMessageView,
)

urlpatterns = [
    path("contacts/", ChatContactsListView.as_view(), name="chat_contacts"),
    path("users/search/", UserSearchView.as_view(), name="chat_user_search"),
    path("conversations/", ConversationListCreateView.as_view(), name="chat_conversations"),
    path("messages/<str:room_name>/", MessageListView.as_view(), name="chat_messages"),
    path("messages/<str:room_name>/voice/", VoiceMessageView.as_view(), name="chat_voice_message"),
    path("messages/<str:room_name>/file/", AttachmentView.as_view(), name="chat_attachment"),
    path("groups/", GroupListView.as_view(), name="chat_groups"),
    path("groups/<str:room_name>/", GroupDetailView.as_view(), name="chat_group"),
    path("groups/<str:room_name>/members/<int:user_id>/", GroupMemberView.as_view(), name="chat_group_member"),
    path("blocks/", ChatBlockListView.as_view(), name="chat_blocks"),
    path("blocks/<int:user_id>/", ChatBlockView.as_view(), name="chat_block"),
]
