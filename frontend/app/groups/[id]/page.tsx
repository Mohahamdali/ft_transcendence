"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { GroupForm } from "@/components/groups/group-form";
import { coverStyle, isStaff, type Group, type Member } from "@/components/groups/types";
import { LockIcon, SettingsIcon } from "@/components/icons";
import { Modal } from "@/components/modal";
import { SimpleFeed } from "@/components/posts-feed/simple-feed";
import { Avatar, Notice, PageLoading, cardClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import { apiDelete, apiPatch, apiPost } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { avatarSrc } from "@/lib/profile";
import { firstError, useApi } from "@/lib/use-api";

function Members({ group, onChanged }: { group: Group; onChanged: () => void }) {
  const { t } = useI18n();
  const { data, failed, reload } = useApi<Member[]>(`/api/groups/${group.id}/members/`);
  const [error, setError] = useState<string | null>(null);
  const staff = isStaff(group.my_role);

  async function act(action: Promise<{ ok: boolean; data: unknown }>) {
    const result = await action.catch(() => null);
    setError(result?.ok ? null : firstError(result?.data) ?? "settings.genericError");
    reload();
    onChanged();
  }

  const path = (member: Member) => `/api/groups/${group.id}/members/${member.id}/`;
  const canManage = (member: Member) =>
    staff && member.role !== "owner" && (member.role !== "admin" || group.my_role === "owner");
  const members = [...(data ?? [])].sort((a, b) => Number(b.role === "pending") - Number(a.role === "pending"));

  return (
    <section className={`${cardClass} p-3 sm:p-4`}>
      {(failed || error) && <Notice feedback={{ type: "error", message: error ?? "settings.genericError" }} />}
      <ul>
        {members.map((member) => (
          <li key={member.id} className="flex flex-wrap items-center gap-3 rounded-2xl p-2">
            <Avatar name={member.username} src={member.avatar} className="h-11 w-11 !ring-0" />
            <div className="min-w-0 flex-1">
              <Link href={`/profile/${member.id}`} className="block truncate font-semibold hover:underline">
                {member.username}
              </Link>
              <p className="text-sm text-slate-500">{t(`groups.role.${member.role}`)}</p>
            </div>
            {canManage(member) && (
              <div className="flex gap-2">
                {member.role === "pending" ? (
                  <button
                    type="button"
                    onClick={() => void act(apiPatch(path(member), { role: "member" }))}
                    className={`${primaryButtonClass} !px-3.5 !py-1.5`}
                  >
                    {t("groups.approve")}
                  </button>
                ) : (
                  group.my_role === "owner" && (
                    <button
                      type="button"
                      onClick={() => void act(apiPatch(path(member), { role: member.role === "admin" ? "member" : "admin" }))}
                      className={`${secondaryButtonClass} !px-3.5 !py-1.5`}
                    >
                      {t(member.role === "admin" ? "groups.removeAdmin" : "groups.makeAdmin")}
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => void act(apiDelete(path(member)))}
                  className={`${secondaryButtonClass} !px-3.5 !py-1.5 !text-[var(--danger)]`}
                >
                  {t(member.role === "pending" ? "groups.decline" : "groups.remove")}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function GroupPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useI18n();
  const router = useRouter();
  const { user, loading: userLoading } = useCurrentUser();
  const { data: group, status, reload, setData } = useApi<Group>(user ? `/api/groups/${encodeURIComponent(id)}/` : null);
  const [tab, setTab] = useState<"posts" | "members">("posts");
  const [dialog, setDialog] = useState<"edit" | "leave" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  if (userLoading || (user && !group && status === null)) return <PageLoading label={t("common.loading")} />;
  if (!user || !group) {
    return <Notice feedback={{ type: "error", message: user ? "groups.notFound" : "settings.loginRequired" }} />;
  }

  const joined = group.my_role !== null && group.my_role !== "pending";
  const canRead = joined || group.privacy === "public";
  const membership = `/api/groups/${group.id}/membership/`;

  async function act(action: () => Promise<{ ok: boolean }>, done: () => void = reload) {
    setBusy(true);
    const result = await action().catch(() => null);
    setBusy(false);
    setError(!result?.ok);
    if (result?.ok) done();
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <section className="overflow-hidden rounded-3xl bg-white shadow-[var(--card-shadow)]">
        <div className="h-40 sm:h-56" style={coverStyle(group)}>
          {group.cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarSrc(group.cover) ?? ""} alt="" className="h-full w-full object-cover" />
          )}
        </div>
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">{group.name}</h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                {group.privacy === "private" && <LockIcon className="h-4 w-4" />}
                {t(`groups.${group.privacy}`)} · {t("groups.memberCount", { count: group.member_count })}
              </p>
            </div>
            <div className="flex gap-2">
              {group.my_role === null ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void act(() => apiPost(membership))}
                  className={primaryButtonClass}
                >
                  {t(group.privacy === "private" ? "groups.askToJoin" : "groups.join")}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => (joined ? setDialog("leave") : void act(() => apiDelete(membership)))}
                  className={secondaryButtonClass}
                >
                  {t(joined ? "groups.leave" : "groups.cancelRequest")}
                </button>
              )}
              {isStaff(group.my_role) && (
                <button
                  type="button"
                  onClick={() => setDialog("edit")}
                  aria-label={t("groups.edit")}
                  title={t("groups.edit")}
                  className={`${secondaryButtonClass} !px-3`}
                >
                  <SettingsIcon />
                </button>
              )}
            </div>
          </div>
          {group.description && (
            <p className="mt-4 whitespace-pre-wrap break-words text-[15px] text-slate-600">
              <bdi>{group.description}</bdi>
            </p>
          )}
          {error && <Notice feedback={{ type: "error", message: "settings.genericError" }} />}
        </div>
        {canRead && (
          <div className="flex gap-6 border-t border-[var(--hairline)] px-6" role="tablist" aria-label={group.name}>
            {(["posts", "members"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className="border-b-2 border-transparent py-3 text-sm font-semibold text-slate-500 aria-selected:border-brand-600 aria-selected:text-brand-600"
              >
                {t(value === "posts" ? "profile.posts" : "groups.members")}
              </button>
            ))}
          </div>
        )}
      </section>

      {!canRead ? (
        <section className="rounded-3xl bg-white px-6 py-12 text-center shadow-[var(--card-shadow)]">
          <LockIcon className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-slate-600">{t(group.my_role === "pending" ? "groups.waiting" : "groups.membersOnly")}</p>
        </section>
      ) : tab === "posts" ? (
        <SimpleFeed user={user} source={{ groupId: group.id }} canPost={joined} emptyText={t("groups.noPosts")} />
      ) : (
        <Members group={group} onChanged={reload} />
      )}

      {dialog === "edit" && (
        <Modal title={t("groups.edit")} onClose={() => setDialog(null)}>
          <GroupForm
            group={group}
            onSaved={(saved) => {
              setData(saved);
              setDialog(null);
            }}
          />
          {group.my_role === "owner" && (
            <button
              type="button"
              onClick={() => setDialog("delete")}
              className="mt-4 w-full text-center text-sm font-semibold text-[var(--danger)] hover:underline"
            >
              {t("groups.delete")}
            </button>
          )}
        </Modal>
      )}
      {(dialog === "leave" || dialog === "delete") && (
        <Modal key={dialog} title={t(dialog === "leave" ? "groups.leave" : "groups.delete")} onClose={() => setDialog(null)}>
          <p className="text-slate-600">
            {t(
              dialog === "delete"
                ? "groups.deleteConfirm"
                : group.my_role === "owner" && group.member_count === 1
                  ? "groups.leaveLast"
                  : "groups.leaveConfirm",
            )}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setDialog(null)} className={secondaryButtonClass}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void act(
                  () => apiDelete(dialog === "leave" ? membership : `/api/groups/${group.id}/`),
                  () => router.push("/groups"),
                )
              }
              className={`${primaryButtonClass} !bg-[var(--danger)]`}
            >
              {t(dialog === "leave" ? "groups.leave" : "groups.delete")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
