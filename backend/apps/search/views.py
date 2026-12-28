from django.contrib.auth import get_user_model
from django.db.models import Case, IntegerField, Q, Value, When
from django.utils.translation import gettext
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.posts.models import Post
from .serializers import (
    SearchParametersSerializer,
    SearchPostSerializer,
    SearchUserSerializer,
)


class SearchPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 50


def empty_page():
    return {"count": 0, "next": None, "previous": None, "results": []}


def paginate_results(queryset, serializer_class, request, page_parameter):
    pagination = SearchPagination()
    pagination.page_query_param = page_parameter
    page = pagination.paginate_queryset(queryset, request)
    return pagination.get_paginated_response(
        serializer_class(page, many=True).data
    ).data


class SearchView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        parameters = SearchParametersSerializer(data=request.query_params)
        parameters.is_valid(raise_exception=True)
        values = parameters.validated_data
        query = values["q"]
        search_type = values["type"]
        sort = values["sort"]
        if search_type == "users" and sort in ("newest", "oldest"):
            return Response(
                {"sort": gettext("Use relevance or username when searching users.")},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user_model = get_user_model()
        users = user_model.objects.exclude(pk=request.user.pk).filter(
            Q(username__icontains=query)
            | Q(first_name__icontains=query)
            | Q(last_name__icontains=query)
        )
        if "online" in request.query_params:
            users = users.filter(is_online=values["online"])
        if sort == "username":
            users = users.order_by("username", "pk")
        else:
            users = users.annotate(
                search_rank=Case(
                    When(username__iexact=query, then=Value(0)),
                    When(username__istartswith=query, then=Value(1)),
                    default=Value(2),
                    output_field=IntegerField(),
                )
            ).order_by("search_rank", "username", "pk")

        posts = Post.objects.visible_to(request.user).filter(content__icontains=query).select_related("author")
        if "author" in values:
            posts = posts.filter(author__username__iexact=values["author"])
        if sort == "newest":
            posts = posts.order_by("-created_at", "-pk")
        elif sort == "oldest":
            posts = posts.order_by("created_at", "pk")
        elif sort == "username":
            posts = posts.order_by("author__username", "-created_at", "-pk")
        else:
            posts = posts.annotate(
                search_rank=Case(
                    When(content__iexact=query, then=Value(0)),
                    When(content__istartswith=query, then=Value(1)),
                    default=Value(2),
                    output_field=IntegerField(),
                )
            ).order_by("search_rank", "-created_at", "-pk")

        if search_type == "users":
            user_data = paginate_results(users, SearchUserSerializer, request, "page")
            post_data = empty_page()
        elif search_type == "posts":
            user_data = empty_page()
            post_data = paginate_results(posts, SearchPostSerializer, request, "page")
        else:
            user_data = paginate_results(users, SearchUserSerializer, request, "users_page")
            post_data = paginate_results(posts, SearchPostSerializer, request, "posts_page")

        return Response(
            {
                "query": query,
                "users": user_data,
                "posts": post_data,
            },
            status=status.HTTP_200_OK,
        )
