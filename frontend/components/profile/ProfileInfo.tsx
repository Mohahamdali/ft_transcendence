import { cardClass } from "@/components/ui";
import type { Profile } from "@/lib/profile";
import { useI18n } from "@/lib/i18n";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</h3>
      <p className="mt-1 whitespace-pre-line text-brand-900">{children}</p>
    </div>
  );
}

export default function ProfileInfo({
  profile,
  alwaysShowBirthDate = false,
}: {
  profile: Profile;
  alwaysShowBirthDate?: boolean;
}) {
  const { t, locale } = useI18n();
  const birthDate = profile.date_of_birth
    ? new Date(`${profile.date_of_birth}T00:00:00`).toLocaleDateString(locale)
    : null;

  return (
    <section className={`mt-4 p-6 sm:p-8 ${cardClass}`}>
      <h2 className="mb-5 text-lg font-bold text-brand-900">{t("profile.about")}</h2>
      <div className="space-y-5">
        <Row label={t("profile.biography")}>{profile.bio || t("profile.notProvided")}</Row>
        <Row label={t("profile.location")}>{profile.location || t("profile.notProvided")}</Row>
        {(birthDate || alwaysShowBirthDate) && (
          <Row label={t("profile.birthDate")}>{birthDate ?? t("profile.notProvided")}</Row>
        )}
      </div>
    </section>
  );
}
