from django.db.models import Q

from .models import Friendship


def are_friends(first_user_id, second_user_id):
    return Friendship.objects.filter(
        Q(sender_id=first_user_id, receiver_id=second_user_id)
        | Q(sender_id=second_user_id, receiver_id=first_user_id),
        status=Friendship.Status.ACCEPTED,
    ).exists()


def audience_allows(audience, owner_id, viewer_id):
    """Checks a UserSettings audience (everyone, friends, nobody) for one viewer."""
    if owner_id == viewer_id or audience == "everyone":
        return True
    return audience == "friends" and are_friends(owner_id, viewer_id)
