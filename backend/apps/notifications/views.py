from django.db.models import F
from django.utils.translation import gettext
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Notification
from .serializers import NotificationReadSerializer, NotificationSerializer
from .services import publish_all_read_state, publish_read_state


class NotificationPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 50


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        unread = request.query_params.get("unread")
        if unread not in (None, "true", "false"):
            return Response(
                {"unread": gettext("Use true or false.")},
                status=status.HTTP_400_BAD_REQUEST,
            )

        notifications = Notification.objects.filter(recipient=request.user)
        if unread == "true":
            notifications = notifications.filter(is_read=False)
        elif unread == "false":
            notifications = notifications.filter(is_read=True)

        paginator = NotificationPagination()
        page = paginator.paginate_queryset(notifications, request)
        serializer = NotificationSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class NotificationUnreadCountView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        count = Notification.objects.filter(
            recipient=request.user,
            is_read=False,
        ).count()
        return Response({"count": count})


class NotificationReadAllView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        updated_count = Notification.objects.filter(
            recipient=request.user,
            is_read=False,
        ).update(is_read=True)
        if updated_count:
            publish_all_read_state(request.user.pk)
        return Response({"updated": updated_count})


class NotificationDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, notification_id):
        notification = Notification.objects.filter(
            pk=notification_id,
            recipient=request.user,
        ).first()
        if notification is None:
            return Response(
                {"error": gettext("Notification not found.")},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = NotificationReadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        is_read = serializer.validated_data["is_read"]
        if notification.is_read != is_read:
            Notification.objects.filter(pk=notification.pk).update(is_read=is_read)
            notification.is_read = is_read
            publish_read_state(notification)

        return Response(NotificationSerializer(notification).data)
