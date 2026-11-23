
from rest_framework import serializers
from .models import Post, Comment


class PostSerializer(serializers.ModelSerializer):
    author = serializers.ReadOnlyField(source="author.username")
    likes_count = serializers.SerializerMethodField()
    is_liked = serializers.SerializerMethodField()

    class Meta:
        model = Post
        fields = [
            "id",
            "author",
            "content",
            "created_at",
            "updated_at",
            "likes_count",
            "is_liked",
        ]
        read_only_fields = [
            "id",
            "author",
            "created_at",
            "updated_at",
            "likes_count",
            "is_liked",
        ]

    def validate_content(self, value):
        content = value.strip()

        if not content:
            raise serializers.ValidationError(
                "Post content cannot be empty."
            )

        if len(content) > 5000:
            raise serializers.ValidationError(
                "Post content cannot exceed 5000 characters."
            )

        return content

    def get_likes_count(self, obj):
        return obj.likes.count()

    def get_is_liked(self, obj):
        request = self.context.get("request")

        if request and request.user.is_authenticated:
            return obj.likes.filter(user=request.user).exists()

        return False


class CommentSerializer(serializers.ModelSerializer):
    user = serializers.ReadOnlyField(source="user.username")

    def validate_content(self, value):
        content = value.strip()

        if not content:
            raise serializers.ValidationError(
                "Comment content cannot be empty."
            )

        if len(content) > 5000:
            raise serializers.ValidationError(
                "Comment content cannot exceed 5000 characters."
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