"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "@/components/modal";
import { Avatar, Notice, inputClass, primaryButtonClass } from "@/components/ui";
import { apiDelete, apiPatch, apiPost, type CurrentUser } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { avatarSrc, fetchUserFriends, type UserFriend } from "@/lib/profile";
import { firstError, useApi } from "@/lib/use-api";

type GroupInfo = {
  room_name: string;
  title: string;
  owner_id: number | null;
  members: { id: number; username: string; avatar: string | null }[];
};

function FriendPicker({
  user,
  exclude = [],
  selected,
  onChange,
}: {
  user: CurrentUser;
  exclude?: number[];
  selected: number[];
  onChange: (ids: number[]) => void;
}) {
  const { t } = useI18n();
  const [friends, setFriends] = useState<UserFriend[] | null>(null);

  useEffect(() => {
    fetchUserFriends(user.id).then(
      (data) => setFriends(data.friends),
      () => setFriends([]),
    );
  }, [user.id]);

  if (!friends) return <p className="py-4 text-sm text-slate-500">{t("common.loading")}</p>;
  const options = friends.filter((friend) => !exclude.includes(friend.id));
  if (!options.length) return <p className="py-4 text-sm text-slate-500">{t("groupChat.noFriends")}</p>;

  return (
    <ul className="max-h-64 space-y-0.5 overflow-y-auto">
      {options.map((friend) => (
        <li key={friend.id}>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl p-2 hover:bg-[var(--fill)]">
            <Avatar name={friend.username} src={avatarSrc(friend.avatar)} className="h-9 w-9 text-sm !ring-0" />
            <span className="min-w-0 flex-1 truncate font-medium">{friend.username}</span>
            <input
              type="checkbox"
              checked={selected.includes(friend.id)}
              onChange={(event) =>
                onChange(
                  event.target.checked ? [...selected, friend.id] : selected.filter((id) => id !== friend.id),
                )
              }
              className="h-5 w-5 accent-brand-600"
            />
          </label>
        </li>
      ))}
    </ul>
  );
}

export function NewGroupDialog({
  user,
  onClose,
  onCreated,
}: {
  user: CurrentUser;
  onClose: () => void;
  onCreated: (roomName: string) => void;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await apiPost<GroupInfo>("/api/chat/groups/", { title, member_ids: selected }).catch(() => null);
    setBusy(false);
    if (result?.ok && result.data) onCreated(result.data.room_name);
    else setError(firstError(result?.data) ?? "settings.genericError");
  }

  return (
    <Modal title={t("groupChat.new")} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-label={t("groupChat.name")}
          placeholder={t("groupChat.name")}
          maxLength={80}
          required
          autoFocus
          className={inputClass}
        />
        <FriendPicker user={user} selected={selected} onChange={setSelected} />
        {error && <Notice feedback={{ type: "error", message: error }} />}
        <button type="submit" disabled={busy || !selected.length || !title.trim()} className={`${primaryButtonClass} w-full`}>
          {t("groupChat.create")}
        </button>
      </form>
    </Modal>
  );
}

export function GroupInfoDialog({
  roomName,
  user,
  onClose,
  onChanged,
  onLeft,
}: {
  roomName: string;
  user: CurrentUser;
  onClose: () => void;
  onChanged: () => void;
  onLeft: () => void;
}) {
  const { t } = useI18n();
  const path = `/api/chat/groups/${roomName}/`;
  const { data: group, setData, failed } = useApi<GroupInfo>(path);
  const [title, setTitle] = useState<string | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOwner = group?.owner_id === user.id;

  async function run(action: () => Promise<{ ok: boolean; data: unknown }>, done: (data: unknown) => void) {
    setBusy(true);
    setError(null);
    const result = await action().catch(() => null);
    setBusy(false);
    if (result?.ok) done(result.data);
    else setError(firstError(result?.data) ?? "settings.genericError");
  }

  const update = (data: unknown) => {
    setData(data as GroupInfo);
    setSelected([]);
    setTitle(null);
    onChanged();
  };

  return (
    <Modal title={group?.title ?? t("groupChat.info")} onClose={onClose}>
      {(error || failed) && <Notice feedback={{ type: "error", message: error ?? "settings.genericError" }} />}
      {group && (
        <div className="space-y-5">
          {isOwner && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void run(() => apiPatch(path, { title }), update);
              }}
              className="flex gap-2"
            >
              <input
                value={title ?? group.title}
                onChange={(event) => setTitle(event.target.value)}
                aria-label={t("groupChat.name")}
                maxLength={80}
                className={inputClass}
              />
              <button type="submit" disabled={busy || !title?.trim()} className={primaryButtonClass}>
                {t("common.save")}
              </button>
            </form>
          )}
          <div>
            <h3 className="mb-1 text-sm font-semibold text-slate-500">
              {t("groups.memberCount", { count: group.members.length })}
            </h3>
            <ul className="max-h-60 overflow-y-auto">
              {group.members.map((member) => (
                <li key={member.id} className="flex items-center gap-3 py-2">
                  <Avatar name={member.username} src={member.avatar} className="h-9 w-9 text-sm !ring-0" />
                  <span className="min-w-0 flex-1 truncate font-medium">{member.username}</span>
                  {member.id === group.owner_id ? (
                    <span className="text-xs font-medium text-slate-500">{t("groups.role.owner")}</span>
                  ) : (
                    isOwner && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            () => apiDelete(`${path}members/${member.id}/`),
                            () => update({ ...group, members: group.members.filter((item) => item.id !== member.id) }),
                          )
                        }
                        className="text-sm font-medium text-[var(--danger)] hover:underline"
                      >
                        {t("groups.remove")}
                      </button>
                    )
                  )}
                </li>
              ))}
            </ul>
          </div>
          {isOwner && (
            <div>
              <h3 className="mb-1 text-sm font-semibold text-slate-500">{t("groupChat.add")}</h3>
              <FriendPicker
                user={user}
                exclude={group.members.map((member) => member.id)}
                selected={selected}
                onChange={setSelected}
              />
              {selected.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => apiPost(path, { member_ids: selected }), update)}
                  className={`${primaryButtonClass} mt-2 w-full`}
                >
                  {t("groupChat.add")}
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => apiDelete(`${path}members/${user.id}/`), onLeft)}
            className="text-sm font-semibold text-[var(--danger)] hover:underline"
          >
            {t("groups.leave")}
          </button>
        </div>
      )}
    </Modal>
  );
}
