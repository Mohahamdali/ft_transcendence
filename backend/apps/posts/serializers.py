from PIL import Image
from django.db.models import Count
from django.utils.translation import gettext
from rest_framework import serializers
from apps.groups.services import is_staff
from .models import Comment, Like, Post, PostAttachment


def can_delete_post(user, post):
    """The author, and the people who run the group the post is in."""
    return post.author_id == user.pk or (post.group_id is not None and is_staff(post.group_id, user))


ALLOWED_ATTACHMENT_TYPES = { "image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf",}
ALLOWED_ATTACHMENT_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".pdf"}
MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024
MAX_ATTACHMENTS_PER_POST = 10
IMAGE_FORMATS_BY_CONTENT_TYPE = {"image/jpeg": "JPEG", "image/png": "PNG", "image/gif": "GIF", "image/webp": "WEBP",}

def attachment_format_is_valid(uploaded_file):
    content_type = uploaded_file.content_type
    try:
        uploaded_file.seek(0)
        if content_type == "application/pdf":
            return uploaded_file.read(5) == b"%PDF-"

        expected_format = IMAGE_FORMATS_BY_CONTENT_TYPE.get(content_type)
        if expected_format is None:
            return False
        with Image.open(uploaded_file) as image:
            actual_format = image.format
            image.verify()
        return actual_format == expected_format
    except Exception:
        return False
    finally:
        uploaded_file.seek(0)


class PostAttachmentSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = PostAttachment
        fields = ["id", "file_name", "file_type", "file_size", "url"]
        read_only_fields = fields

    def get_url(self, obj):
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.file.url)
        return obj.file.url


class PostSerializer(serializers.ModelSerializer):
    author = serializers.ReadOnlyField(source="author.username")
    author_avatar = serializers.SerializerMethodField()
    reaction_counts = serializers.SerializerMethodField()
    my_reaction = serializers.SerializerMethodField()
    comment_count = serializers.IntegerField(source="comments.count", read_only=True)
    is_saved = serializers.SerializerMethodField()
    group = serializers.SerializerMethodField()
    can_delete = serializers.SerializerMethodField()
    attachments = PostAttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = Post
        fields = [ "id", "author", "author_id", "author_avatar", "content", "created_at", "updated_at", "attachments", "reaction_counts", "my_reaction", "comment_count", "is_saved", "group", "can_delete",]
        read_only_fields = [ "id", "author", "author_id", "author_avatar", "created_at", "updated_at", "reaction_counts", "my_reaction",]

    def get_author_avatar(self, obj):
        profile = getattr(obj.author, "profile", None)
        if profile and profile.avatar:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(profile.avatar.url)
            return profile.avatar.url
        return None

    def validate_content(self, value):
        content = value.strip()

        if len(content) > 5000:
            raise serializers.ValidationError( gettext("Post content cannot exceed 5000 characters."))
        return content

    def get_reaction_counts(self, obj):
        counts = {reaction.value: 0 for reaction in Like.Reaction}
        for item in obj.likes.values("reaction").annotate(count=Count("id")):
            counts[item["reaction"]] = item["count"]
        return counts

    def get_my_reaction(self, obj):
        request = self.context.get("request")

        if request and request.user.is_authenticated:
            return obj.likes.filter(user=request.user).values_list("reaction", flat=True).first()
        return None

    def get_group(self, obj):
        return {"id": obj.group_id, "name": obj.group.name} if obj.group_id else None

    def get_can_delete(self, obj):
        request = self.context.get("request")
        return bool(request and can_delete_post(request.user, obj))

    def get_is_saved(self, obj):
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return obj.saves.filter(user=request.user).exists()
        return False


class CommentSerializer(serializers.ModelSerializer):
    user = serializers.ReadOnlyField(source="user.username")
    user_avatar = serializers.SerializerMethodField()
    like_count = serializers.SerializerMethodField()
    is_liked = serializers.SerializerMethodField()

    def get_like_count(self, obj):
        return len(obj.likes.all())

    def get_is_liked(self, obj):
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return any(like.user_id == request.user.pk for like in obj.likes.all())
        return False

    def get_user_avatar(self, obj):
        profile = getattr(obj.user, "profile", None)
        if profile and profile.avatar:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(profile.avatar.url)
            return profile.avatar.url
        return None

    def validate_content(self, value):
        content = value.strip()

        if not content:
            raise serializers.ValidationError( gettext("Comment content cannot be empty."))

        if len(content) > 5000:
            raise serializers.ValidationError(gettext("Comment content cannot exceed 5000 characters."))
        return content

    class Meta:
        model = Comment
        fields = ["id", "user", "user_id", "user_avatar", "parent", "content", "created_at", "like_count", "is_liked", ]
        read_only_fields = ["id", "user", "user_id", "parent", "created_at",]
