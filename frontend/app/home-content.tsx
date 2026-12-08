"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon, HeartIcon, ImageIcon, UsersIcon } from "@/components/icons";
import { LogoMark } from "@/components/logo";
import { LogoutButton } from "@/components/nav";
import { Avatar } from "@/components/ui";
import { useCurrentUser } from "@/components/use-current-user";
import { PostsFeed } from "@/components/posts-feed";
import { useI18n } from "@/lib/i18n";
import {
  PROFILE_CHANGED_EVENT,
  avatarSrc,
  fetchMyProfile,
  type Profile,
} from "@/lib/profile";

export default function HomeContent() {
  const { t } = useI18n();
  const { user, loading } = useCurrentUser();
  const [profile, setProfile] = useState<Profile | null>(null);
  const features = [
    { icon: <UsersIcon />, title: t("home.connect"), text: t("home.connectText") },
    { icon: <ImageIcon />, title: t("home.share"), text: t("home.shareText") },
    { icon: <HeartIcon />, title: t("home.belong"), text: t("home.belongText") },
  ];

  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }

    let active = true;
    const loadProfile = () => {
      fetchMyProfile()
        .then((data) => {
          if (active) setProfile(data);
        })
        .catch(() => {
          if (active) setProfile(null);
        });
    };

    loadProfile();
    window.addEventListener(PROFILE_CHANGED_EVENT, loadProfile);
    const onUserStatusChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; isOnline?: boolean }>).detail;
      if (detail?.userId && detail.userId === String(user.id)) {
        setProfile((prev) =>
          prev ? { ...prev, is_online: Boolean(detail.isOnline) } : prev
        );
      }
    };
    window.addEventListener("user-status-changed", onUserStatusChanged);
    return () => {
      active = false;
      window.removeEventListener(PROFILE_CHANGED_EVENT, loadProfile);
      window.removeEventListener("user-status-changed", onUserStatusChanged);
    };
  }, [user?.id]);

  if (loading) {
    return (
      <div className="flex justify-center py-24" aria-label={t("home.loading")}>
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
      </div>
    );
  }

if (user) {
  const coverUrl = avatarSrc(profile?.cover);
  const avatarUrl = avatarSrc(profile?.avatar);
  const isOnline = profile?.is_online ?? true;

  return (
    <div className="space-y-8">
      <section className="mx-auto w-full max-w-3xl overflow-hidden rounded-3xl bg-white shadow-xl shadow-brand-900/10 ring-1 ring-brand-100">
        <div className="relative h-40 sm:h-48">
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <Image
              src="/connecta-hero.jpg"
              alt=""
              fill
              sizes="(min-width: 640px) 576px, 100vw"
              className="object-cover"
              priority
            />
          )}
        </div>

        <div className="-mt-12 flex flex-col items-center px-8 pb-10 text-center">
          <div className="relative inline-block">
            <Avatar name={user.username} src={avatarUrl} className="relative h-24 w-24 text-4xl" />
            <span
              title={isOnline ? t("home.online") : t("home.offline")}
              className={`absolute bottom-1 right-1 h-4 w-4 rounded-full ring-2 ring-white ${
                isOnline ? "bg-emerald-500" : "bg-slate-400"
              }`}
            />
          </div>

          <h1 className="mt-4 text-2xl font-bold">{user.username}</h1>

          <p className="text-sm text-slate-500">@{user.username}</p>

          <p className="mt-5 max-w-sm text-slate-600">
            {t("home.welcomeBack")}
          </p>

          <LogoutButton className="mt-8" />
        </div>
      </section>

      <PostsFeed user={user} avatarUrl={avatarUrl} isOnline={isOnline} />
    </div>
  );
} // modify by maen-naj

  return (
    <div className="space-y-20">
      <section className="grid items-center gap-12 lg:grid-cols-[1fr_1.15fr]">
        <div className="text-center lg:text-left">
          <div className="flex items-center justify-center gap-4 lg:justify-start">
            <LogoMark className="h-16 w-16 sm:h-20 sm:w-20" />
            <div className="text-left">
              <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">Connecta</h1>
              <p className="mt-1 text-lg text-slate-500 sm:text-xl">{t("home.tagline")}</p>
            </div>
          </div>
          <p className="mx-auto mt-8 max-w-md text-2xl font-medium leading-snug text-brand-900/90 lg:mx-0">
            {t("home.heroText")}
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3 lg:justify-start">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-full bg-brand-600 px-7 py-3.5 font-semibold text-white shadow-lg shadow-brand-600/30 transition hover:bg-brand-700"
            >
              {t("home.getStarted")}
              <ArrowRightIcon />
            </Link>
            <a
              href="#about"
              className="rounded-full border-2 border-brand-900/80 px-7 py-3 font-semibold text-brand-900 transition hover:bg-white"
            >
              {t("home.learnMore")}
            </a>
          </div>
          <p className="mt-6 text-sm text-slate-500">
            {t("home.alreadyMember")}{" "}
            <Link href="/login" className="font-semibold text-brand-600 hover:underline">
              {t("auth.login")}
            </Link>
          </p>
        </div>

        <div className="relative overflow-hidden rounded-[2rem] shadow-2xl shadow-brand-900/20 ring-1 ring-white/60">
          <Image
            src="/connecta-hero.jpg"
            alt={t("home.heroImage")}
            width={936}
            height={445}
            priority
            sizes="(min-width: 1024px) 600px, 100vw"
            className="h-auto w-full"
          />
        </div>
      </section>

      <section className="flex justify-center">
        <Image
          src="/connecta-community.jpg"
          alt={t("home.communityImage")}
          width={1536}
          height={1024}
          sizes="(min-width: 1024px) 896px, 100vw"
          className="h-auto w-full max-w-4xl"
        />
      </section>

      <section id="about" className="scroll-mt-8">
        <h2 className="text-center text-3xl font-bold">{t("home.aboutTitle")}</h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-slate-500">
          {t("home.aboutText")}
        </p>
        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="rounded-3xl bg-white p-7 shadow-lg shadow-brand-900/5 ring-1 ring-brand-100"
            >
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-100 text-brand-600">
                {feature.icon}
              </span>
              <h3 className="mt-5 text-lg font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">{feature.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
