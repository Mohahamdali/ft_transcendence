from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('notifications', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='notification',
            name='event_type',
            field=models.CharField(choices=[('post_created', 'Post created'), ('post_updated', 'Post updated'), ('post_deleted', 'Post deleted'), ('post_liked', 'Post liked'), ('post_reaction_updated', 'Post reaction updated'), ('post_unliked', 'Post unliked'), ('comment_created', 'Comment created'), ('comment_deleted', 'Comment deleted'), ('friend_request', 'Friend request'), ('friend_request_accepted', 'Friend request accepted'), ('friend_request_rejected', 'Friend request rejected'), ('friend_request_cancelled', 'Friend request cancelled'), ('friend_removed', 'Friend removed'), ('message_received', 'Message received'), ('profile_updated', 'Profile updated'), ('user_blocked', 'User blocked'), ('user_unblocked', 'User unblocked')], max_length=32),
        ),
    ]
