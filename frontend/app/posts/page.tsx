
"use client";

import Link from "next/link";
import { useCurrentUser } from "@/components/use-current-user";
import { PostsFeed } from "@/components/posts-feed";
import { useI18n } from "@/lib/i18n";

export default function PostsPage() {
  const { user, loading } = useCurrentUser();
  const { t } = useI18n();

  if (loading) {
    return (
      <div className="mx-auto flex min-h-72 w-full max-w-5xl items-center justify-center px-4">
        <div className="flex items-center gap-3 rounded-2xl bg-white/80 px-5 py-4 text-sm font-medium text-slate-600 shadow-lg shadow-brand-900/5 ring-1 ring-brand-100">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
          {t("posts.loadingFeed")}
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex min-h-72 w-full max-w-5xl items-center justify-center px-4">
        <section className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl shadow-brand-900/10 ring-1 ring-brand-100">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-100 text-brand-600">
            <span className="text-2xl" aria-hidden="true">✦</span>
          </div>
          <h1 className="mt-5 text-xl font-bold tracking-tight text-brand-900">
            {t("posts.communityWaiting")}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            {t("posts.loginDescription")}
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700"
          >
            {t("posts.loginContinue")}
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
      <PostsFeed user={user} />
    </div>
  );
}
