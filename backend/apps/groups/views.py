from django.db import transaction
from django.db.models import CharField, Count, OuterRef, Q, Subquery
from django.shortcuts import get_object_or_404
from django.utils.translation import gettext
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.images import delete_files
from apps.notifications.models import Notification
from apps.notifications.services import create_notification

from .models import Group, Membership
from .serializers import GroupSerializer
from .services import STAFF_ROLES, delete_group, joined_group_ids, leave

Role = Membership.Role
MAX_OWNED_GROUPS = 20


class GroupPagination(PageNumberPagination):
    page_size = 24


def groups_for(user):
    my_role = Membership.objects.filter(group=OuterRef("pk"), user=user).values("role")[:1]
    return Group.objects.annotate(
        member_count=Count("memberships", filter=~Q(memberships__role=Role.PENDING)),
        my_role=Subquery(my_role, output_field=CharField()),
    )


def require_role(group, *roles):
    if group.my_role not in roles:
        raise PermissionDenied(gettext("You cannot do this in this group."))


class GroupListView(APIView):
    def get(self, request):
        groups = groups_for(request.user).order_by("-member_count", "name", "pk")
        query = request.query_params.get("q", "").strip()[:80]
        if query:
            groups = groups.filter(Q(name__icontains=query) | Q(description__icontains=query))
        if request.query_params.get("mine") == "1":
            groups = groups.filter(pk__in=joined_group_ids(request.user))
        paginator = GroupPagination()
        page = paginator.paginate_queryset(groups, request)
        return paginator.get_paginated_response(GroupSerializer(page, many=True, context={"request": request}).data)

    def post(self, request):
        if Membership.objects.filter(user=request.user, role=Role.OWNER).count() >= MAX_OWNED_GROUPS:
            return Response({"error": gettext("You already own 20 groups.")}, status=status.HTTP_400_BAD_REQUEST)
        serializer = GroupSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            group = serializer.save()
            Membership.objects.create(group=group, user=request.user, role=Role.OWNER)
        group = groups_for(request.user).get(pk=group.pk)
        return Response(GroupSerializer(group, context={"request": request}).data, status=status.HTTP_201_CREATED)


class GroupBaseView(APIView):
    def get_group(self, request, pk):
        return get_object_or_404(groups_for(request.user), pk=pk)


class GroupDetailView(GroupBaseView):
    def get(self, request, pk):
        return Response(GroupSerializer(self.get_group(request, pk), context={"request": request}).data)

    def patch(self, request, pk):
        group = self.get_group(request, pk)
        require_role(group, *STAFF_ROLES)
        old_cover = (group.cover.storage, group.cover.name) if group.cover else None
        serializer = GroupSerializer(group, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        # Opening a private group would expose posts written for its members only.
        if group.privacy == Group.Privacy.PRIVATE and serializer.validated_data.get("privacy") == Group.Privacy.PUBLIC:
            return Response(
                {"error": gettext("A private group cannot become public.")}, status=status.HTTP_400_BAD_REQUEST
            )
        serializer.save()
        if old_cover and "cover" in serializer.validated_data:
            delete_files([old_cover])
        return Response(serializer.data)

    def delete(self, request, pk):
        group = self.get_group(request, pk)
        require_role(group, Role.OWNER)
        with transaction.atomic():
            delete_group(group)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MyMembershipView(GroupBaseView):
    """Join (or ask to join) and leave."""

    def post(self, request, pk):
        group = self.get_group(request, pk)
        private = group.privacy == Group.Privacy.PRIVATE
        membership, created = Membership.objects.get_or_create(
            group=group, user=request.user, defaults={"role": Role.PENDING if private else Role.MEMBER}
        )
        if created and private:
            for staff in group.memberships.filter(role__in=STAFF_ROLES).select_related("user"):
                create_notification(
                    recipient=staff.user,
                    actor=request.user,
                    event_type=Notification.EventType.GROUP_JOIN_REQUEST,
                    message=f"{request.user.username} wants to join {group.name}.",
                    target_url=f"/groups/{group.pk}",
                )
        return Response({"my_role": membership.role})

    def delete(self, request, pk):
        leave(self.get_group(request, pk), request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MemberListView(GroupBaseView):
    def get(self, request, pk):
        group = self.get_group(request, pk)
        if group.privacy == Group.Privacy.PRIVATE:
            require_role(group, Role.OWNER, Role.ADMIN, Role.MEMBER)
        members = group.memberships.select_related("user__profile").order_by("created_at")
        if group.my_role not in STAFF_ROLES:
            members = members.exclude(role=Role.PENDING)
        return Response(
            [
                {
                    "id": member.user_id,
                    "username": member.user.username,
                    "avatar": (
                        member.user.profile.avatar.url
                        if getattr(member.user, "profile", None) and member.user.profile.avatar
                        else None
                    ),
                    "role": member.role,
                }
                for member in members[:500]
            ]
        )


class MemberDetailView(GroupBaseView):
    def get_member(self, request, pk, user_id):
        group = self.get_group(request, pk)
        require_role(group, *STAFF_ROLES)
        member = get_object_or_404(group.memberships.select_related("user"), user_id=user_id)
        if member.role == Role.OWNER or (member.role == Role.ADMIN and group.my_role != Role.OWNER):
            raise PermissionDenied(gettext("You cannot do this in this group."))
        return group, member

    def patch(self, request, pk, user_id):
        group, member = self.get_member(request, pk, user_id)
        role = request.data.get("role")
        if role not in (Role.ADMIN, Role.MEMBER) or (role == Role.ADMIN and group.my_role != Role.OWNER):
            raise PermissionDenied(gettext("You cannot do this in this group."))
        approved = member.role == Role.PENDING
        member.role = role
        member.save(update_fields=["role"])
        if approved:
            create_notification(
                recipient=member.user,
                actor=request.user,
                event_type=Notification.EventType.GROUP_JOIN_APPROVED,
                message=f"You can now take part in {group.name}.",
                target_url=f"/groups/{group.pk}",
            )
        return Response({"role": member.role})

    def delete(self, request, pk, user_id):
        _, member = self.get_member(request, pk, user_id)
        member.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
