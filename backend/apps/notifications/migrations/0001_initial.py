import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="Notification",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                (
                    "event_type",
                    models.CharField(
                        choices=[
                            ("post_created", "Post created"),
                            ("post_updated", "Post updated"),
                            ("post_deleted", "Post deleted"),
                            ("post_liked", "Post liked"),
                            ("post_reaction_updated", "Post reaction updated"),
                            ("post_unliked", "Post unliked"),
                            ("comment_created", "Comment created"),
                            ("comment_deleted", "Comment deleted"),
                            ("friend_request", "Friend request"),
                            (
                                "friend_request_accepted",
                                "Friend request accepted",
                            ),
                            (
                                "friend_request_rejected",
                                "Friend request rejected",
                            ),
                            (
                                "friend_request_cancelled",
                                "Friend request cancelled",
                            ),
                            ("friend_removed", "Friend removed"),
                        ],
                        max_length=32,
                    ),
                ),
                ("message", models.CharField(max_length=300)),
                ("target_url", models.CharField(blank=True, max_length=500)),
                ("is_read", models.BooleanField(default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "actor",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="notifications_sent",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "recipient",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="notifications",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "ordering": ["-created_at", "-pk"],
            },
        ),
        migrations.AddIndex(
            model_name="notification",
            index=models.Index(
                fields=["recipient", "is_read", "-created_at"],
                name="notif_recipient_read_date_idx",
            ),
        ),
    ]
