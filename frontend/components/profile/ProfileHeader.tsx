import type { ReactNode } from "react";
import { Avatar, cardClass } from "@/components/ui";
import { avatarSrc, type Profile } from "@/lib/profile";

export default function ProfileHeader({
  profile,
  subtitle,
  actions,
}: {
  profile: Profile;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <section className={`flex flex-wrap items-center gap-5 p-6 sm:p-8 ${cardClass}`}>
      <Avatar
        name={profile.username}
        src={avatarSrc(profile.avatar)}
        className="h-24 w-24 text-4xl"
      />

      <div className="min-w-0 flex-1">
        <h1 className="truncate text-2xl font-bold tracking-tight text-brand-900">
          {profile.username}
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
        {profile.location && (
          <p className="mt-1 text-sm text-slate-500">{profile.location}</p>
        )}
      </div>

      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </section>
  );
}
