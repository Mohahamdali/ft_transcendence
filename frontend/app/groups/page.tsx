"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GroupForm } from "@/components/groups/group-form";
import { coverStyle, type Group } from "@/components/groups/types";
import { LockIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { EmptyNote, Notice, PageLoading, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import { useI18n } from "@/lib/i18n";
import { avatarSrc } from "@/lib/profile";
import { useApi } from "@/lib/use-api";

export default function GroupsPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, loading: userLoading } = useCurrentUser();
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, loading, failed } = useApi<{ count: number; next: string | null; results: Group[] }>(
    user ? `/api/groups/?page=${page}&mine=${mine ? 1 : 0}&q=${encodeURIComponent(query)}` : null,
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  if (userLoading) return <PageLoading label={t("common.loading")} />;
  if (!user) return <Notice feedback={{ type: "error", message: "settings.loginRequired" }} />;

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{t("navigation.groups")}</h1>
        <button type="button" onClick={() => setCreating(true)} className={`${primaryButtonClass} gap-1.5`}>
          <PlusIcon className="h-4 w-4" />
          {t("groups.create")}
        </button>
      </div>
      <div className="mb-5 flex flex-wrap gap-3">
        <div className="flex rounded-xl bg-[var(--fill-strong)] p-1" role="group" aria-label={t("navigation.groups")}>
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={mine === value}
              onClick={() => {
                setMine(value);
                setPage(1);
              }}
              className="rounded-lg px-4 py-1.5 text-sm font-medium transition aria-pressed:bg-white aria-pressed:shadow-sm"
            >
              {t(value ? "groups.mine" : "groups.discover")}
            </button>
          ))}
        </div>
        <label className="flex min-w-52 flex-1 items-center gap-2 rounded-xl bg-white px-3.5 shadow-[var(--card-shadow)]">
          <SearchIcon className="h-4 w-4 text-slate-500" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label={t("groups.search")}
            placeholder={t("groups.search")}
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm focus:outline-none"
          />
        </label>
      </div>

      {failed && <Notice feedback={{ type: "error", message: "settings.connectionError" }} />}
      {!data && loading && <PageLoading label={t("common.loading")} />}
      {data?.results.length === 0 && <EmptyNote>{t(mine ? "groups.emptyMine" : "groups.empty")}</EmptyNote>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data?.results.map((group, index) => (
          <li key={group.id} className="rise" style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}>
            <Link
              href={`/groups/${group.id}`}
              className="block h-full overflow-hidden rounded-3xl bg-white shadow-[var(--card-shadow)] transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <div className="h-28 overflow-hidden" style={coverStyle(group)}>
                {group.cover && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarSrc(group.cover) ?? ""} alt="" loading="lazy" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="p-4">
                <h2 className="flex items-center gap-1.5 font-semibold">
                  <span className="truncate">{group.name}</span>
                  {group.privacy === "private" && <LockIcon className="h-4 w-4 shrink-0 text-slate-500" />}
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  {t("groups.memberCount", { count: group.member_count })}
                  {group.my_role && ` · ${t(`groups.role.${group.my_role}`)}`}
                </p>
                {group.description && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{group.description}</p>}
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {data && (page > 1 || data.next) && (
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className={secondaryButtonClass}>
            {t("common.previous")}
          </button>
          <button type="button" disabled={!data.next} onClick={() => setPage(page + 1)} className={secondaryButtonClass}>
            {t("common.next")}
          </button>
        </div>
      )}
      {creating && (
        <Modal title={t("groups.create")} onClose={() => setCreating(false)}>
          <GroupForm onSaved={(group) => router.push(`/groups/${group.id}`)} />
        </Modal>
      )}
    </div>
  );
}
