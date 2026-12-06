from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("chat", "0002_chatblock_message_read_at"),
    ]

    operations = [
        migrations.AddField(
            model_name="conversation",
            name="explicitly_started",
            field=models.BooleanField(default=False),
        ),
    ]
