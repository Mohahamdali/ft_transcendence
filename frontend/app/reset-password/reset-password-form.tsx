"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LockIcon } from "@/components/icons";
import { AuthCard, Field, Notice, SubmitButton } from "@/components/ui";
import { apiPost, errorText, tooManyRequests } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type Feedback = { type: "success" | "error"; message: string; values?: Record<string, number> } | null;

const INVALID_LINK = "This link is invalid or expired.";

export default function ResetPasswordForm() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const uid = searchParams.get("uid") ?? "";
  const token = searchParams.get("token") ?? "";
  const [linkBroken, setLinkBroken] = useState(!uid || !token);
  const [done, setDone] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(
    !uid || !token ? { type: "error", message: "auth.resetLinkInvalid" } : null,
  );
  const requestPending = useRef(false);

  useEffect(() => {
    document.title = `${t("auth.resetTitle")} · Connecta`;
  }, [t]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestPending.current || linkBroken || done) return;

    const form = event.currentTarget;
    const fields = new FormData(form);

    if (fields.get("password") !== fields.get("confirm")) {
      setFeedback({ type: "error", message: "auth.passwordMismatch" });
      return;
    }

    requestPending.current = true;
    setIsSubmitting(true);
    setFeedback(null);

    try {
      const { status, data, retryAfter } = await apiPost("/api/users/password-reset/confirm/", {
        uid,
        token,
        new_password: fields.get("password"),
      });

      if (status === 200) {
        form.reset();
        setDone(true);
        setFeedback({ type: "success", message: "auth.passwordChanged" });
        window.setTimeout(() => router.push("/login"), 1500);
        return;
      }

      const error = errorText(data);
      if (status === 400 && error === INVALID_LINK) {
        setLinkBroken(true);
        setFeedback({ type: "error", message: "auth.resetLinkInvalid" });
        return;
      }

      if (status === 429) {
        setFeedback({ type: "error", ...tooManyRequests(retryAfter) });
        return;
      }

      let message = "settings.genericError";
      if (status === 400 && error) message = error;
      else if (status === 403) message = "auth.securityFailed";
      setFeedback({ type: "error", message });
    } catch {
      setFeedback({ type: "error", message: "auth.connectionFailed" });
    } finally {
      requestPending.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <AuthCard
      title={t("auth.resetTitle")}
      subtitle={t("auth.resetHint")}
      footer={
        linkBroken ? (
          <Link href="/forgot-password" className="font-semibold text-brand-600 hover:underline">
            {t("auth.requestNewLink")}
          </Link>
        ) : (
          <Link href="/login" className="font-semibold text-brand-600 hover:underline">
            {t("auth.backToLogin")}
          </Link>
        )
      }
    >
      {linkBroken ? (
        <Notice feedback={feedback} />
      ) : (
        <form
          method="post"
          onSubmit={handleSubmit}
          onChange={() => feedback?.type === "error" && setFeedback(null)}
          aria-busy={isSubmitting}
          className="space-y-5"
        >
          <Field
            id="reset-password"
            label={t("auth.newPassword")}
            icon={<LockIcon />}
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            disabled={isSubmitting || done}
            hint={t("auth.passwordHint")}
          />
          <Field
            id="reset-confirm"
            label={t("auth.confirmPassword")}
            icon={<LockIcon />}
            name="confirm"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            disabled={isSubmitting || done}
          />
          <Notice feedback={feedback} />
          <SubmitButton loading={isSubmitting} loadingText={t("auth.savingNewPassword")}>
            {t("auth.saveNewPassword")}
          </SubmitButton>
        </form>
      )}
    </AuthCard>
  );
}
