from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils.translation import gettext
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from apps.chat.services import broadcast_message, chat_block_status, create_message, get_direct_conversation
from apps.core.images import clean_image, delete_files

from .models import Listing

MAX_IMAGES = 6
SORTS = {
    "newest": ["-created_at", "-pk"],
    "price_low": ["price", "-pk"],
    "price_high": ["-price", "-pk"],
}


class ListingSerializer(serializers.ModelSerializer):
    price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0"))
    images = serializers.SerializerMethodField()
    seller = serializers.SerializerMethodField()

    class Meta:
        model = Listing
        fields = [
            "id", "title", "description", "price", "currency", "category", "condition",
            "location", "is_sold", "created_at", "images", "seller",
        ]
        read_only_fields = ["id", "created_at"]

    def get_images(self, listing):
        return [{"id": image.pk, "url": image.image.url} for image in listing.images.all()]

    def get_seller(self, listing):
        profile = getattr(listing.seller, "profile", None)
        return {
            "id": listing.seller_id,
            "username": listing.seller.username,
            "avatar": profile.avatar.url if profile and profile.avatar else None,
        }


class FilterSerializer(serializers.Serializer):
    q = serializers.CharField(required=False, allow_blank=True, max_length=100)
    category = serializers.ChoiceField(choices=Listing.Category.choices, required=False, allow_blank=True)
    condition = serializers.ChoiceField(choices=Listing.Condition.choices, required=False, allow_blank=True)
    currency = serializers.ChoiceField(choices=Listing.Currency.choices, required=False, allow_blank=True)
    min_price = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    max_price = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    seller = serializers.IntegerField(required=False, max_value=2**63 - 1, min_value=1)
    sort = serializers.ChoiceField(choices=list(SORTS), required=False, default="newest")


class ListingPagination(PageNumberPagination):
    page_size = 24


class ContactThrottle(UserRateThrottle):
    scope = "marketplace_contact"
    rate = "20/hour"


def read_images(request, room_left):
    """Validated, re-encoded pictures from the request, or a ValueError with a message to show."""
    uploads = request.FILES.getlist("images")
    if len(uploads) > room_left:
        raise ValueError(gettext("A listing can have up to 6 photos."))
    try:
        return [clean_image(upload) for upload in uploads]
    except ValueError as error:
        raise ValueError(gettext("Use a JPEG, PNG, GIF or WebP image of 5 MB or less.")) from error


class ListingListView(APIView):
    def get(self, request):
        filters = FilterSerializer(data=request.query_params)
        filters.is_valid(raise_exception=True)
        values = filters.validated_data
        _, _, hidden_sellers = chat_block_status(request.user)
        listings = (
            Listing.objects.select_related("seller__profile")
            .prefetch_related("images")
            .exclude(seller__in=hidden_sellers)
        )
        # Sold items stay visible on the seller's own page only.
        if "seller" in values:
            listings = listings.filter(seller_id=values["seller"])
        else:
            listings = listings.filter(is_sold=False)
        if values.get("q"):
            listings = listings.filter(Q(title__icontains=values["q"]) | Q(description__icontains=values["q"]))
        for field in ("category", "condition", "currency"):
            if values.get(field):
                listings = listings.filter(**{field: values[field]})
        if "min_price" in values:
            listings = listings.filter(price__gte=values["min_price"])
        if "max_price" in values:
            listings = listings.filter(price__lte=values["max_price"])
        paginator = ListingPagination()
        page = paginator.paginate_queryset(listings.order_by(*SORTS[values["sort"]]), request)
        return paginator.get_paginated_response(ListingSerializer(page, many=True).data)

    def post(self, request):
        serializer = ListingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            images = read_images(request, MAX_IMAGES)
        except ValueError as error:
            return Response({"error": str(error)}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            listing = serializer.save(seller=request.user)
            for image in images:
                listing.images.create(image=image)
        return Response(ListingSerializer(listing).data, status=status.HTTP_201_CREATED)


class ListingDetailView(APIView):
    def get_listing(self, request, pk, mine=False):
        listing = get_object_or_404(Listing.objects.select_related("seller__profile"), pk=pk)
        if mine and listing.seller_id != request.user.pk:
            raise PermissionDenied(gettext("You are not the owner."))
        return listing

    def get(self, request, pk):
        return Response(ListingSerializer(self.get_listing(request, pk)).data)

    def patch(self, request, pk):
        listing = self.get_listing(request, pk, mine=True)
        serializer = ListingSerializer(listing, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        removed_ids = request.data.getlist("remove_images") if hasattr(request.data, "getlist") else []
        removed = listing.images.filter(pk__in=[pk for pk in removed_ids if str(pk).isdigit()])
        try:
            images = read_images(request, MAX_IMAGES - listing.images.count() + removed.count())
        except ValueError as error:
            return Response({"error": str(error)}, status=status.HTTP_400_BAD_REQUEST)
        files = [(image.image.storage, image.image.name) for image in removed]
        with transaction.atomic():
            serializer.save()
            removed.delete()
            for image in images:
                listing.images.create(image=image)
        delete_files(files)
        return Response(ListingSerializer(listing).data)

    def delete(self, request, pk):
        listing = self.get_listing(request, pk, mine=True)
        files = [(image.image.storage, image.image.name) for image in listing.images.all()]
        listing.delete()
        delete_files(files)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ContactSellerView(APIView):
    throttle_classes = [ContactThrottle]

    def post(self, request, pk):
        listing = get_object_or_404(Listing, pk=pk, is_sold=False)
        text = request.data.get("message")
        text = text.strip() if isinstance(text, str) else ""
        if not text or len(text) > 1000:
            return Response(
                {"error": gettext("Write a message of 1 to 1000 characters.")}, status=status.HTTP_400_BAD_REQUEST
            )
        conversation = get_direct_conversation(request.user, listing.seller_id)
        message = conversation and create_message(
            conversation.pk,
            request.user,
            listing.seller_id,
            # Putting something up for sale means accepting questions about it.
            ignore_privacy=True,
            content=f"{listing.title}\n{settings.FRONTEND_URL}/marketplace/{listing.pk}\n\n{text}",
        )
        if not message:
            return Response(
                {"error": gettext("This conversation is not available.")}, status=status.HTTP_400_BAD_REQUEST
            )
        broadcast_message(conversation.name, message)
        return Response({"room_name": conversation.name}, status=status.HTTP_201_CREATED)
