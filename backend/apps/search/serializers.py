from rest_framework import serializers

from apps.posts.models import Post
from django.contrib.auth import get_user_model


User = get_user_model()


class SearchParametersSerializer(serializers.Serializer):
    q = serializers.CharField(
        required=True,
        allow_blank=False,
        trim_whitespace=True,
        min_length=1,
        max_length=100,
    )
    type = serializers.ChoiceField(
        choices=("all", "users", "posts"),
        required=False,
        default="all",
    )
    sort = serializers.ChoiceField(
        choices=("relevance", "newest", "oldest", "username"),
        required=False,
        default="relevance",
    )
    online = serializers.BooleanField(required=False)
    author = serializers.CharField(
        required=False,
        allow_blank=False,
        trim_whitespace=True,
        max_length=150,
    )


class SearchUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "is_online"]
        read_only_fields = fields


class SearchPostSerializer(serializers.ModelSerializer):
    author = serializers.SerializerMethodField()

    class Meta:
        model = Post
        fields = ["id", "content", "created_at", "author"]
        read_only_fields = fields

    def get_author(self, post):
        return {"id": post.author_id, "username": post.author.username}
