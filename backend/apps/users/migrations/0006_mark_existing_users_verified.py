from django.db import migrations


def mark_verified(apps, schema_editor):
    User = apps.get_model("users", "User")
    User.objects.filter(email_verified=False).update(email_verified=True)


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0005_user_totp_last_step"),
    ]

    operations = [
        migrations.RunPython(mark_verified, migrations.RunPython.noop),
    ]
