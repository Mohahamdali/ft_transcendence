"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCurrentUser } from "@/components/use-current-user";
import { SinglePost } from "@/components/posts-feed/single-post";
import { useI18n } from "@/lib/i18n";

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useCurrentUser();
  const { t } = useI18n();

  if (loading) {
    return (
      <div className="flex justify-center py-24" aria-label={t("posts.loading")}>
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <p className="text-slate-600">{t("posts.loginDescription")}</p>
        <Link
          href="/login"
          className="mt-6 inline-flex rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          {t("posts.loginContinue")}
        </Link>
      </div>
    );
  }

  return <SinglePost user={user} postId={id} />;
}
