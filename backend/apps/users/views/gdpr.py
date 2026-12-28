import json
from smtplib import SMTPException

from django.contrib.auth import logout
from django.db.models import Q
from django.http import HttpResponse
from django.utils import timezone
from django.utils.translation import gettext
from rest_framework.decorators import api_view
from rest_framework.response import Response

from apps.calls.models import Call
from apps.chat.groups import leave_group as leave_group_chat
from apps.chat.models import ChatBlock, Conversation, Message, MessageReaction
from apps.chat.services import message_files
from apps.core.images import delete_files
from apps.friends.models import Friendship
from apps.games.models import Game
from apps.groups.services import leave as leave_community
from apps.marketplace.models import ListingImage
from apps.notifications.models import Notification
from apps.posts.models import Comment, CommentLike, Like, Post, PostAttachment, SavedPost
from apps.profiles.models import Profile
from apps.reels.models import Reel

from ..models import UserSettings
from .emails import send_account_deleted_email, send_data_export_email


def _iso(value):
    return value.isoformat() if value else None


def _file(field):
    return field.name if field else None


def _profile_data(user):
    profile = Profile.objects.filter(user=user).first()
    if profile is None:
        return None
    return {
        "date_of_birth": _iso(profile.date_of_birth),
        "location": profile.location,
        "avatar": _file(profile.avatar),
        "cover": _file(profile.cover),
    }


def _posts_data(user):
    return [
        {
            "id": post.id,
            "content": post.content,
            "created_at": _iso(post.created_at),
            "updated_at": _iso(post.updated_at),
            "attachments": [
                {
                    "file": _file(attachment.file),
                    "file_name": attachment.file_name,
                    "file_type": attachment.file_type,
                    "file_size": attachment.file_size,
                    "created_at": _iso(attachment.created_at),
                }
                for attachment in post.attachments.all()
            ],
        }
        for post in Post.objects.filter(author=user).prefetch_related("attachments").order_by("created_at")
    ]


def _comments_data(user):
    return [
        {
            "id": comment.id,
            "post_id": comment.post_id,
            "parent_id": comment.parent_id,
            "content": comment.content,
            "created_at": _iso(comment.created_at),
        }
        for comment in Comment.objects.filter(user=user).order_by("created_at")
    ]


def _reactions_data(user):
    return [
        {
            "post_id": like.post_id,
            "reaction": like.reaction,
            "created_at": _iso(like.created_at),
        }
        for like in Like.objects.filter(user=user).order_by("created_at")
    ]


def _comment_likes_data(user):
    return [
        {"comment_id": like.comment_id, "created_at": _iso(like.created_at)}
        for like in CommentLike.objects.filter(user=user).order_by("created_at")
    ]


def _saved_posts_data(user):
    return [
        {"post_id": saved.post_id, "created_at": _iso(saved.created_at)}
        for saved in SavedPost.objects.filter(user=user).order_by("created_at")
    ]


def _friendships_data(user):
    friendships = Friendship.objects.filter(
        Q(sender=user) | Q(receiver=user)
    ).select_related("sender", "receiver").order_by("created_at")
    return [
        {
            "with": (f.receiver if f.sender_id == user.id else f.sender).username,
            "direction": "sent" if f.sender_id == user.id else "received",
            "status": f.status,
            "created_at": _iso(f.created_at),
            "updated_at": _iso(f.updated_at),
        }
        for f in friendships
    ]


def _conversations_data(user):
    return [
        {
            "id": conversation.id,
            "name": conversation.name,
            "title": conversation.title,
            "created_at": _iso(conversation.created_at),
            "participants": [p.username for p in conversation.participants.all()],
        }
        for conversation in Conversation.objects.filter(participants=user).prefetch_related("participants").order_by("created_at")
    ]


def _messages_data(user):
    return [
        {
            "conversation_id": message.conversation_id,
            "content": message.content,
            "audio": _file(message.audio),
            "audio_duration": message.audio_duration,
            "attachment": _file(message.attachment),
            "attachment_name": message.attachment_name,
            "created_at": _iso(message.created_at),
            "read_at": _iso(message.read_at),
        }
        for message in Message.objects.filter(sender=user).order_by("created_at")
    ]


def _blocks_data(user):
    return [
        {"blocked": block.blocked.username, "created_at": _iso(block.created_at)}
        for block in ChatBlock.objects.filter(blocker=user).select_related("blocked").order_by("created_at")
    ]


def _notifications_data(user):
    return [
        {
            "event_type": n.event_type,
            "message": n.message,
            "target_url": n.target_url,
            "is_read": n.is_read,
            "created_at": _iso(n.created_at),
        }
        for n in Notification.objects.filter(recipient=user).order_by("created_at")
    ]


def _api_keys_data(user):
    return [
        {
            "name": key.name,
            "prefix": key.prefix,
            "created_at": _iso(key.created_at),
            "last_used_at": _iso(key.last_used_at),
            "revoked_at": _iso(key.revoked_at),
        }
        for key in user.api_keys.order_by("created_at")
    ]


def _settings_data(user):
    return {
        field.name: getattr(UserSettings.of(user.pk), field.name)
        for field in UserSettings._meta.fields
        if field.name not in ("id", "user")
    }


def _sessions_data(user):
    return [
        {
            "user_agent": session.user_agent,
            "ip_address": session.ip_address,
            "created_at": _iso(session.created_at),
            "last_used": _iso(session.last_used),
        }
        for session in user.login_sessions.all()
    ]


def _calls_data(user):
    return [
        {
            "caller": call.caller.username,
            "callee": call.callee.username,
            "video": call.video,
            "status": call.status,
            "created_at": _iso(call.created_at),
            "answered_at": _iso(call.answered_at),
            "ended_at": _iso(call.ended_at),
        }
        for call in Call.objects.filter(Q(caller=user) | Q(callee=user)).select_related("caller", "callee")
    ]


def _message_reactions_data(user):
    return [
        {"message_id": reaction.message_id, "emoji": reaction.emoji}
        for reaction in MessageReaction.objects.filter(user=user)
    ]


def _games_data(user):
    return [
        {
            "kind": game.kind,
            "players": [game.player1.username, game.player2.username],
            "status": game.status,
            "winner": [None, game.player1.username, game.player2.username][game.winner or 0],
            "created_at": _iso(game.created_at),
            "updated_at": _iso(game.updated_at),
        }
        for game in Game.objects.of(user).select_related("player1", "player2")
    ]


def _groups_data(user):
    return [
        {"group": membership.group.name, "role": membership.role, "created_at": _iso(membership.created_at)}
        for membership in user.group_memberships.select_related("group").order_by("created_at")
    ]


def _listings_data(user):
    return [
        {
            "id": listing.pk,
            "title": listing.title,
            "description": listing.description,
            "price": str(listing.price),
            "currency": listing.currency,
            "category": listing.category,
            "condition": listing.condition,
            "location": listing.location,
            "is_sold": listing.is_sold,
            "created_at": _iso(listing.created_at),
            "images": [_file(image.image) for image in listing.images.all()],
        }
        for listing in user.listings.prefetch_related("images")
    ]


def _reels_data(user):
    return [
        {"id": reel.pk, "video": _file(reel.video), "caption": reel.caption, "created_at": _iso(reel.created_at)}
        for reel in user.reels.all()
    ]


def _reel_comments_data(user):
    return [
        {"reel_id": comment.reel_id, "content": comment.content, "created_at": _iso(comment.created_at)}
        for comment in user.reel_comments.all()
    ]


def _reel_marks_data(marks):
    return [{"reel_id": mark.reel_id, "created_at": _iso(mark.created_at)} for mark in marks.order_by("created_at")]


def _user_data(user):
    return {
        "exported_at": timezone.now().isoformat(),
        "account": {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "bio": user.bio,
            "date_joined": _iso(user.date_joined),
            "last_login": _iso(user.last_login),
            "last_seen": _iso(user.last_seen),
            "email_verified": user.email_verified,
            "two_factor_enabled": user.two_factor_enabled,
            "linked_42_account": user.intra_id is not None,
        },
        "profile": _profile_data(user),
        "posts": _posts_data(user),
        "comments": _comments_data(user),
        "reactions": _reactions_data(user),
        "comment_likes": _comment_likes_data(user),
        "saved_posts": _saved_posts_data(user),
        "friendships": _friendships_data(user),
        "chat_conversations": _conversations_data(user),
        "chat_messages_sent": _messages_data(user),
        "chat_blocks": _blocks_data(user),
        "notifications": _notifications_data(user),
        "api_keys": _api_keys_data(user),
        "settings": _settings_data(user),
        "sessions": _sessions_data(user),
        "calls": _calls_data(user),
        "groups": _groups_data(user),
        "chat_reactions": _message_reactions_data(user),
        "games": _games_data(user),
        "marketplace_listings": _listings_data(user),
        "reels": _reels_data(user),
        "reel_comments": _reel_comments_data(user),
        "reel_likes": _reel_marks_data(user.reel_likes),
        "reel_views": _reel_marks_data(user.reel_views),
    }


@api_view(["POST"])
def export_my_data(request):
    data = _user_data(request.user)

    try:
        send_data_export_email(request.user)
    except (SMTPException, OSError):
        pass

    response = HttpResponse(json.dumps(data, indent=2, default=str), content_type="application/json")
    response["Content-Disposition"] = 'attachment; filename="my-data.json"'
    return response


def _uploaded_files(user):
    files = [attachment.file for attachment in PostAttachment.objects.filter(post__author=user)]
    files += [image.image for image in ListingImage.objects.filter(listing__seller=user)]
    files += [reel.video for reel in Reel.objects.filter(author=user)]
    profile = Profile.objects.filter(user=user).first()
    if profile is not None:
        files += [profile.avatar, profile.cover]
    return [(f.storage, f.name) for f in files if f] + message_files(Message.objects.filter(sender=user))


def erase_user(user):
    """Delete an account with its content and files."""
    # Hand over or close the groups first, so none is left without an owner.
    for membership in user.group_memberships.select_related("group"):
        leave_community(membership.group, user)
    for conversation in user.chat_conversations.filter(is_group=True):
        leave_group_chat(conversation, user)
    files = _uploaded_files(user)
    conversation_ids = list(user.chat_conversations.values_list("pk", flat=True))
    user.delete()
    Conversation.objects.filter(pk__in=conversation_ids, participants__isnull=True).delete()
    delete_files(files)


@api_view(["POST"])
def delete_my_account(request):
    user = request.user
    data = request.data
    if not isinstance(data, dict):
        return Response({"error": gettext("Expected a JSON object")}, status=400)

    if user.has_usable_password():
        password = data.get("password")
        if not isinstance(password, str) or not user.check_password(password):
            return Response({"error": gettext("Wrong password")}, status=400)
    else:
        confirm = data.get("confirm")
        if confirm != user.username:
            return Response({"error": gettext("Type your username to confirm")}, status=400)

    email, username = user.email, user.username
    erase_user(user)
    logout(request)

    try:
        send_account_deleted_email(email, username)
    except (SMTPException, OSError):
        pass

    return Response({"message": gettext("Your account was deleted.")}, status=200)