from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("posts", "0004_postattachment"),
    ]

    operations = [
        migrations.AddField(
            model_name="like",
            name="reaction",
            field=models.CharField(
                choices=[
                    ("liked", "Like"),
                    ("haha", "Haha"),
                    ("sad", "Sad"),
                    ("angry", "Angry"),
                ],
                default="liked",
                max_length=10,
            ),
        ),
    ]
