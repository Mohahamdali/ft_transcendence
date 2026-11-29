import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


def migrate_direct_conversation_names(apps, schema_editor):
    Conversation = apps.get_model("chat", "Conversation")
    Message = apps.get_model("chat", "Message")
    database = schema_editor.connection.alias

    for conversation in (
        Conversation.objects.using(database)
        .filter(name__startswith="dm_")
        .iterator()
    ):
        participant_ids = list(
            conversation.participants.using(database).values_list("pk", flat=True)
        )
        if len(participant_ids) != 2:
            continue

        first_id, second_id = sorted(participant_ids)
        new_name = f"dm_{first_id}_{second_id}"
        existing = (
            Conversation.objects.using(database)
            .filter(name=new_name)
            .exclude(pk=conversation.pk)
            .first()
        )
        if existing is None:
            conversation.name = new_name
            conversation.save(using=database, update_fields=["name"])
            continue

        Message.objects.using(database).filter(
            conversation_id=conversation.pk
        ).update(conversation_id=existing.pk)
        through = Conversation.participants.through
        for participant_id in participant_ids:
            through.objects.using(database).get_or_create(
                conversation_id=existing.pk,
                user_id=participant_id,
            )
        conversation.delete(using=database)


class Migration(migrations.Migration):

    dependencies = [
        ("chat", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AlterField(
            model_name="message",
            name="content",
            field=models.TextField(max_length=2000),
        ),
        migrations.AddField(
            model_name="message",
            name="read_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.RunPython(
            migrate_direct_conversation_names,
            migrations.RunPython.noop,
        ),
        migrations.CreateModel(
            name="ChatBlock",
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
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "blocked",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="chat_blocks_received",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "blocker",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="chat_blocks_created",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
        ),
        migrations.AddConstraint(
            model_name="chatblock",
            constraint=models.UniqueConstraint(
                fields=("blocker", "blocked"),
                name="unique_chat_block",
            ),
        ),
        migrations.AddConstraint(
            model_name="chatblock",
            constraint=models.CheckConstraint(
                condition=~models.Q(blocker=models.F("blocked")),
                name="chat_block_cannot_block_self",
            ),
        ),
    ]
