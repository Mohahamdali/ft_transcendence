
from django.db.models import Count
from django.utils.translation import gettext
from rest_framework import serializers

from .models import Comment, Like, Post, PostAttachment


ALLOWED_ATTACHMENT_TYPES = {
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "application/pdf",
}
ALLOWED_ATTACHMENT_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".pdf"}
MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024
MAX_ATTACHMENTS_PER_POST = 10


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
    attachments = PostAttachmentSerializer(many=True, read_only=True)

    class Meta:
        model = Post
        fields = [
            "id",
            "author",
            "author_avatar",
            "content",
            "created_at",
            "updated_at",
            "attachments",
            "reaction_counts",
            "my_reaction",
        ]
        read_only_fields = [
            "id",
            "author",
            "author_avatar",
            "created_at",
            "updated_at",
            "reaction_counts",
            "my_reaction",
        ]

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
            raise serializers.ValidationError(
                gettext("Post content cannot exceed 5000 characters.")
            )

        return content

    def get_reaction_counts(self, obj):
        counts = {reaction.value: 0 for reaction in Like.Reaction}
        for item in obj.likes.values("reaction").annotate(count=Count("id")):
            counts[item["reaction"]] = item["count"]
        return counts

    def get_my_reaction(self, obj):
        request = self.context.get("request")

        if request and request.user.is_authenticated:
            return obj.likes.filter(user=request.user).values_list(
                "reaction", flat=True
            ).first()

        return None


class CommentSerializer(serializers.ModelSerializer):
    user = serializers.ReadOnlyField(source="user.username")

    def validate_content(self, value):
        content = value.strip()

        if not content:
            raise serializers.ValidationError(
                gettext("Comment content cannot be empty.")
            )

        if len(content) > 5000:
            raise serializers.ValidationError(
                gettext("Comment content cannot exceed 5000 characters.")
            )

        return content

    class Meta:
        model = Comment
        fields = [
            "id",
            "user",
            "content",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "user",
            "created_at",
        ]