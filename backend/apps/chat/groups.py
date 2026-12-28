"""Group conversations: several people in one chat room, managed by an owner."""
import re
import uuid

from django.contrib.auth import get_user_model
from django.db import transaction
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils.translation import gettext
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.images import delete_files
from apps.friends.services import are_friends
from apps.notifications.models import Notification
from apps.notifications.services import create_notification

from .models import Conversation, GroupRead
from .services import message_files

User = get_user_model()
GROUP_ROOM_PATTERN = re.compile(r"grp_[0-9a-f]{32}")
MAX_MEMBERS = 50
MAX_TITLE = 80


def group_for_room(user, room_name):
    if not GROUP_ROOM_PATTERN.fullmatch(room_name):
        return None
    return Conversation.objects.filter(name=room_name, is_group=True, participants=user).first()


def leave_group(conversation, user):
    """Remove a member; the oldest account left takes over, and an empty group is deleted."""
    with transaction.atomic():
        conversation = Conversation.objects.select_for_update().get(pk=conversation.pk)
        conversation.participants.remove(user)
        GroupRead.objects.filter(conversation=conversation, user=user).delete()
        heir = conversation.participants.order_by("pk").first()
        if heir is None:
            files = message_files(conversation.messages.all())
            conversation.delete()
            transaction.on_commit(lambda: delete_files(files))
        elif conversation.owner_id in (None, user.pk):
            conversation.owner = heir
            conversation.save(update_fields=["owner"])


def _clean_title(value):
    title = value.strip() if isinstance(value, str) else ""
    return title if 0 < len(title) <= MAX_TITLE else None


def _group_data(conversation, request):
    members = conversation.participants.select_related("profile").order_by("username")
    return {
        "room_name": conversation.name,
        "title": conversation.title,
        "owner_id": conversation.owner_id,
        "members": [
            {
                "id": member.pk,
                "username": member.username,
                "avatar": (
                    member.profile.avatar.url
                    if getattr(member, "profile", None) and member.profile.avatar
                    else None
                ),
            }
            for member in members
        ],
    }


def _bad(message):
    return Response({"error": message}, status=status.HTTP_400_BAD_REQUEST)


def _add_members(conversation, actor, member_ids):
    """Only friends can be added, so nobody is pulled into a chat by a stranger."""
    if not isinstance(member_ids, list) or not all(type(pk) is int for pk in member_ids):
        return gettext("Choose the people to add.")
    member_ids = set(member_ids) - {actor.pk}
    users = list(User.objects.filter(pk__in=member_ids))
    if not users or len(users) != len(member_ids) or not all(are_friends(actor.pk, user.pk) for user in users):
        return gettext("You can only add your friends.")
    current = set(conversation.participants.values_list("pk", flat=True))
    if len(current | member_ids) > MAX_MEMBERS:
        return gettext("A group can have at most 50 people.")
    for user in users:
        if user.pk in current:
            continue
        conversation.participants.add(user)
        create_notification(
            recipient=user,
            actor=actor,
            event_type=Notification.EventType.GROUP_CHAT_ADDED,
            message=f"{actor.username} added you to a group chat.",
            target_url=f"/chat?room={conversation.name}",
        )
    return None


class GroupListView(APIView):
    def post(self, request):
        title = _clean_title(request.data.get("title"))
        if title is None:
            return _bad(gettext("Give the group a name of 1 to 80 characters."))
        with transaction.atomic():
            conversation = Conversation.objects.create(
                name=f"grp_{uuid.uuid4().hex}",
                title=title,
                is_group=True,
                owner=request.user,
                explicitly_started=True,
            )
            conversation.participants.add(request.user)
            error = _add_members(conversation, request.user, request.data.get("member_ids"))
            if error:
                transaction.set_rollback(True)
                return _bad(error)
        return Response(_group_data(conversation, request), status=status.HTTP_201_CREATED)


class GroupDetailView(APIView):
    def get_group(self, request, room_name, owner_only=False):
        conversation = group_for_room(request.user, room_name)
        if conversation is None:
            raise Http404
        if owner_only and conversation.owner_id != request.user.pk:
            self.permission_denied(request, message=gettext("Only the group owner can do this."))
        return conversation

    def get(self, request, room_name):
        return Response(_group_data(self.get_group(request, room_name), request))

    def patch(self, request, room_name):
        conversation = self.get_group(request, room_name, owner_only=True)
        title = _clean_title(request.data.get("title"))
        if title is None:
            return _bad(gettext("Give the group a name of 1 to 80 characters."))
        conversation.title = title
        conversation.save(update_fields=["title"])
        return Response(_group_data(conversation, request))

    def post(self, request, room_name):
        conversation = self.get_group(request, room_name, owner_only=True)
        with transaction.atomic():
            Conversation.objects.select_for_update().get(pk=conversation.pk)
            error = _add_members(conversation, request.user, request.data.get("member_ids"))
        return _bad(error) if error else Response(_group_data(conversation, request))


class GroupMemberView(GroupDetailView):
    http_method_names = ["delete", "options"]

    def delete(self, request, room_name, user_id):
        conversation = self.get_group(request, room_name, owner_only=user_id != request.user.pk)
        member = get_object_or_404(conversation.participants, pk=user_id)
        leave_group(conversation, member)
        return Response(status=status.HTTP_204_NO_CONTENT)
