import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

class Migration(migrations.Migration):
    initial = True
    dependencies = [migrations.swappable_dependency(settings.AUTH_USER_MODEL)]
    operations = [
        migrations.CreateModel(
            name="Friendship",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("status", models.CharField(choices=[("pending", "Pending"), ("accepted", "Accepted"), ("rejected", "Rejected")], default="pending", max_length=10)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("receiver", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="received_friend_requests", to=settings.AUTH_USER_MODEL)),
                ("sender", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="sent_friend_requests", to=settings.AUTH_USER_MODEL)),
            ],
            options={"indexes": [models.Index(fields=["receiver", "status"], name="friends_receiv_3c3a4f_idx"), models.Index(fields=["sender", "status"], name="friends_sender_8e87d4_idx")]},
        ),
        migrations.AddConstraint(model_name="friendship", constraint=models.UniqueConstraint(fields=("sender", "receiver"), name="friends_unique_request_direction")),
        migrations.AddConstraint(model_name="friendship", constraint=models.CheckConstraint(condition=~models.Q(sender=models.F("receiver")), name="friends_prevent_self_request")),
    ]
