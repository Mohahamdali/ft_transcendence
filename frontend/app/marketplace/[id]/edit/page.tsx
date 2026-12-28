"use client";

import { useParams } from "next/navigation";
import { ListingForm } from "@/components/marketplace/listing-form";
import type { Listing } from "@/components/marketplace/types";
import { Notice, PageLoading } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { useApi } from "@/lib/use-api";

export default function EditListingPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useI18n();
  const { data, loading } = useApi<Listing>(`/api/marketplace/${encodeURIComponent(id)}/`);
  if (data) return <ListingForm listing={data} />;
  if (loading) return <PageLoading label={t("common.loading")} />;
  return <Notice feedback={{ type: "error", message: "market.notFound" }} />;
}
