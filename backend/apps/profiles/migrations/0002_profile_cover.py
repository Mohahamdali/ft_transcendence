from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("profiles", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="cover",
            field=models.ImageField(blank=True, null=True, upload_to="covers/"),
        ),
    ]
