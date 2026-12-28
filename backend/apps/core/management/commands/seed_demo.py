"""Fills the site with an invented community, or removes it again with --remove."""
import secrets
from datetime import timedelta
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.chat.models import Conversation, GroupRead, Message
from apps.chat.services import direct_room_name
from apps.friends.models import Friendship
from apps.groups.models import Group, Membership
from apps.marketplace.models import Listing
from apps.notifications.models import Notification
from apps.posts.models import Comment, Like, Post
from apps.profiles.models import Profile
from apps.users.views.gdpr import erase_user
from demo import content

User = get_user_model()
# Marks every demo account. The .test ending never exists, so no email can be delivered.
EMAIL_DOMAIN = "@demo.connecta.test"
IMAGES = Path(content.__file__).parent / "images"


def picture(name):
    return ContentFile((IMAGES / f"{name}.jpg").read_bytes(), name=f"{name}.jpg")


def backdate(instance, moment, *fields):
    """created_at is set automatically on save, so it is corrected afterwards."""
    type(instance).objects.filter(pk=instance.pk).update(**{field: moment for field in fields or ("created_at",)})


class Command(BaseCommand):
    help = "Add an invented community with posts, groups, chats and listings (--remove deletes it)."

    def add_arguments(self, parser):
        parser.add_argument("--remove", action="store_true", help="Delete the demo accounts and all they created.")

    def handle(self, *args, remove, **options):
        accounts = User.objects.filter(email__endswith=EMAIL_DOMAIN)
        if remove:
            count = accounts.count()
            for user in list(accounts):
                with transaction.atomic():
                    erase_user(user)
            self.stdout.write(f"Removed {count} demo accounts and their content.")
            return
        if accounts.exists():
            raise CommandError("The demo is already here. Run this with --remove first to start again.")
        names = [person[0] for person in content.PEOPLE]
        if User.objects.filter(username__in=names).exists():
            raise CommandError("A demo username is already used by a real account.")

        password = secrets.token_urlsafe(12)
        self.now = timezone.now()
        with transaction.atomic():
            self.people = [self.add_person(person, password) for person in content.PEOPLE]
            self.add_friends()
            self.add_groups()
            self.add_posts()
            self.add_listings()
            self.add_chats()
        self.stdout.write("Demo ready. All demo accounts share this password (it is not shown again):")
        self.stdout.write(f"  {self.people[0].email}  {password}")

    def ago(self, **delta):
        return self.now - timedelta(**delta)

    def add_person(self, person, password):
        username, first, last, city, born, bio, avatar, cover = person
        user = User.objects.create_user(
            username, f"{username}{EMAIL_DOMAIN}", password,
            first_name=first, last_name=last, bio=bio, email_verified=True, date_joined=self.ago(days=200),
        )
        profile, _ = Profile.objects.get_or_create(user=user)
        profile.location, profile.date_of_birth = city, born
        profile.avatar, profile.cover = picture(avatar), picture(cover)
        profile.save()
        return user

    def add_friends(self):
        for pairs, status in ((content.FRIENDS, "accepted"), (content.REQUESTS, "pending")):
            for sender, receiver in pairs:
                Friendship.objects.create(sender=self.people[sender], receiver=self.people[receiver], status=status)
        for sender, receiver in content.REQUESTS:
            self.notify(receiver, sender, "friend_request", "sent you a friend request.", "/friends", 50)

    def notify(self, recipient, actor, event_type, text, url, minutes, is_read=False):
        if recipient == actor:
            return
        actor = self.people[actor]
        notification = Notification.objects.create(
            recipient=self.people[recipient], actor=actor, event_type=event_type,
            message=f"{actor.username} {text}", target_url=url, is_read=is_read,
        )
        backdate(notification, self.ago(minutes=minutes))

    def add_groups(self):
        self.groups = {}
        for name, privacy, cover, description, members in content.GROUPS:
            group = Group.objects.create(name=name, privacy=privacy, description=description, cover=picture(cover))
            self.groups[name] = group
            for position, member in enumerate(members):
                Membership.objects.create(
                    group=group, user=self.people[member], role="member" if position else "owner"
                )

    def add_posts(self):
        for author, hours, text, pictures, group, reactions, comments in content.POSTS:
            post = Post.objects.create(author=self.people[author], content=text, group=self.groups.get(group))
            backdate(post, self.ago(hours=hours), "created_at", "updated_at")
            for name in pictures:
                file = picture(name)
                post.attachments.create(
                    file=file, file_name=file.name, file_type="image/jpeg", file_size=file.size
                )
            url = f"/posts/{post.pk}"
            for person, reaction in reactions.items():
                Like.objects.create(user=self.people[person], post=post, reaction=reaction)
                self.notify(author, person, "post_liked", "liked your post.", url, hours * 50, hours > 20)
            minutes = hours * 60
            for position, (person, comment_text, replies) in enumerate(comments):
                minutes = minutes * 3 // 4
                comment = Comment.objects.create(user=self.people[person], post=post, content=comment_text)
                backdate(comment, self.ago(minutes=minutes))
                self.notify(author, person, "comment_created", "commented on your post.", url, minutes, hours > 20)
                for reply_author, reply_text in replies:
                    reply = Comment.objects.create(
                        user=self.people[reply_author], post=post, parent=comment, content=reply_text
                    )
                    backdate(reply, self.ago(minutes=minutes * 4 // 5))

    def add_listings(self):
        for (seller, title, price, currency, category, condition, city, hours, sold, pictures, text) in content.LISTINGS:
            listing = Listing.objects.create(
                seller=self.people[seller], title=title, price=price, currency=currency, category=category,
                condition=condition, location=city, is_sold=sold, description=text,
            )
            backdate(listing, self.ago(hours=hours))
            for name in pictures:
                listing.images.create(image=picture(name))

    def add_chats(self):
        for members, messages in content.CHATS:
            pair = [self.people[index] for index in members]
            room = Conversation.objects.create(
                name=direct_room_name(pair[0].pk, pair[1].pk), explicitly_started=True
            )
            self.fill_chat(room, pair, messages)
        title, members, messages = content.GROUP_CHAT
        people = [self.people[index] for index in members]
        room = Conversation.objects.create(
            name=f"grp_{secrets.token_hex(16)}", title=title, is_group=True, owner=people[0], explicitly_started=True
        )
        saved = self.fill_chat(room, people, messages)
        # Everyone has seen all but the last message.
        for person in people:
            GroupRead.objects.create(conversation=room, user=person, last_message_id=saved[-2].pk)

    def fill_chat(self, room, people, messages):
        room.participants.add(*people)
        saved = []
        for position, (sender, minutes, text) in enumerate(messages):
            message = Message.objects.create(conversation=room, sender=self.people[sender], content=text)
            backdate(message, self.ago(minutes=minutes))
            if position < len(messages) - 1:
                backdate(message, self.ago(minutes=minutes - 1), "read_at")
            saved.append(message)
        return saved
