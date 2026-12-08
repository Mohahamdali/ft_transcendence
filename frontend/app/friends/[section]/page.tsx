"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo } from "react";
import FriendCard from "@/components/friends/FriendCard";
import { useFriends } from "@/components/friends/FriendsProvider";
import type { Person } from "@/components/friends/types";
import { EmptyNote, PageLoading, secondaryButtonClass } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

type SectionConfig = {
  title: string;
  empty: string;
  mode: "invitation" | "suggestion" | "friend" | "sent";
  items: { person: Person; requestId?: number }[];
  showCount?: boolean;
};

export default function FriendsSectionPage() {
  const params = useParams<{ section: string }>();
  const section = params?.section ?? "";
  const { t } = useI18n();
  const { users, friends, invitations, sentRequests, sentIds, dismissedIds, loading, error } = useFriends();

  const suggestions = useMemo(
    () =>
      users.filter(
        (u) =>
          !friends.some((f) => f.id === u.id) &&
          !invitations.some((i) => i.person.id === u.id) &&
          !sentIds.includes(u.id) &&
          !dismissedIds.includes(u.id),
      ),
    [users, friends, invitations, sentIds, dismissedIds],
  );

  const config: SectionConfig | null = useMemo(() => {
    switch (section) {
      case "invitations":
        return {
          title: t("friends.invitations"),
          empty: t("friends.noInvitations"),
          mode: "invitation",
          items: invitations,
          showCount: true,
        };
      case "sent":
        return {
          title: t("friends.sentRequests"),
          empty: t("friends.noSentRequests"),
          mode: "sent",
          items: sentRequests,
          showCount: true,
        };
      case "suggestions":
        return {
          title: t("friends.suggestions"),
          empty: t("friends.noSuggestions"),
          mode: "suggestion",
          items: suggestions.map((person) => ({ person })),
          showCount: true,
        };
      case "all":
        return {
          title: t("friends.allFriends"),
          empty: t("friends.noFriends"),
          mode: "friend",
          items: friends.map((person) => ({ person })),
          showCount: true,
        };
      default:
        return null;
    }
  }, [section, invitations, sentRequests, suggestions, friends, t]);

  if (loading) return <PageLoading label={t("common.loading")} />;

  if (!config) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <Link href="/friends" className={secondaryButtonClass}>
          ← {t("navigation.friends")}
        </Link>
        <EmptyNote>{t("friends.unavailableSection")}</EmptyNote>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-5 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/friends" className={secondaryButtonClass}>
            ← {t("common.back")}
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-brand-900">
            {config.title}
            {config.showCount && (
              <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-600">
                {config.items.length}
              </span>
            )}
          </h1>
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
          {error}
        </p>
      )}

      {config.items.length ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {config.items.map((item) => (
            <FriendCard
              key={`${config.mode}-${item.requestId ?? item.person.id}`}
              person={item.person}
              mode={config.mode}
              requestId={item.requestId}
            />
          ))}
        </div>
      ) : (
        <EmptyNote>{config.empty}</EmptyNote>
      )}
    </div>
  );
}

