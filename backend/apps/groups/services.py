from django.db import transaction

from apps.core.images import delete_files

from .models import Group, Membership

STAFF_ROLES = (Membership.Role.OWNER, Membership.Role.ADMIN)


def joined_group_ids(user):
    return Membership.objects.filter(user=user).exclude(role=Membership.Role.PENDING).values("group_id")


def role_in(group_id, user):
    return Membership.objects.filter(group_id=group_id, user=user).values_list("role", flat=True).first()


def is_member(group_id, user):
    return role_in(group_id, user) not in (None, Membership.Role.PENDING)


def is_staff(group_id, user):
    return role_in(group_id, user) in STAFF_ROLES


def delete_group(group):
    from apps.posts.models import PostAttachment

    files = [(a.file.storage, a.file.name) for a in PostAttachment.objects.filter(post__group=group)]
    if group.cover:
        files.append((group.cover.storage, group.cover.name))
    group.delete()
    transaction.on_commit(lambda: delete_files(files))


@transaction.atomic
def leave(group, user):
    """An owner who leaves hands the group to an admin, else the oldest member; an empty group is deleted."""
    Group.objects.select_for_update().get(pk=group.pk)
    membership = Membership.objects.filter(group=group, user=user).first()
    if membership is None:
        return
    was_owner = membership.role == Membership.Role.OWNER
    membership.delete()
    if not was_owner:
        return
    others = group.memberships.exclude(role=Membership.Role.PENDING).order_by("created_at", "pk")
    heir = others.filter(role=Membership.Role.ADMIN).first() or others.first()
    if heir is None:
        delete_group(group)
    else:
        heir.role = Membership.Role.OWNER
        heir.save(update_fields=["role"])
