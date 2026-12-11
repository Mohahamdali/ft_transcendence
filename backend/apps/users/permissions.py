from django.utils.translation import gettext
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission, SAFE_METHODS

OWNER_FIELDS = ("author", "sender", "owner")


def get_owner(obj):
    for field in OWNER_FIELDS:
        if hasattr(obj, field):
            return getattr(obj, field)
    return obj


class IsOwnerOrReadOnly(BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        return get_owner(obj) == request.user


def check_owner(request, obj):
    if not IsOwnerOrReadOnly().has_object_permission(request, None, obj):
        raise PermissionDenied(gettext("You are not the owner."))