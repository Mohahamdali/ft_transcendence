"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { MailIcon } from "@/components/icons";
import { AuthCard, Field, Notice, SubmitButton } from "@/components/ui";
import { apiPost, tooManyRequests } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type Feedback = { type: "success" | "error"; message: string; values?: Record<string, number> } | null;

export default function ForgotPasswordForm() {
  const { t } = useI18n();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const requestPending = useRef(false);

  useEffect(() => {
    document.title = `${t("auth.forgotTitle")} · Connecta`;
  }, [t]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestPending.current) return;

    const fields = new FormData(event.currentTarget);

    requestPending.current = true;
    setIsSubmitting(true);
    setFeedback(null);

    try {
      const { status, retryAfter } = await apiPost("/api/users/password-reset/", {
        email: fields.get("email"),
      });

      if (status === 200) {
        setFeedback({ type: "success", message: "auth.resetLinkSent" });
        return;
      }

      if (status === 429) {
        setFeedback({ type: "error", ...tooManyRequests(retryAfter) });
        return;
      }

      let message = "settings.genericError";
      if (status === 403) message = "auth.securityFailed";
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
      title={t("auth.forgotTitle")}
      subtitle={t("auth.forgotHint")}
      footer={
        <Link href="/login" className="font-semibold text-brand-600 hover:underline">
          {t("auth.backToLogin")}
        </Link>
      }
    >
      <form
        method="post"
        onSubmit={handleSubmit}
        onChange={() => feedback?.type === "error" && setFeedback(null)}
        aria-busy={isSubmitting}
        className="space-y-5"
      >
        <Field
          id="forgot-email"
          label={t("auth.email")}
          icon={<MailIcon />}
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          disabled={isSubmitting}
        />
        <Notice feedback={feedback} />
        <SubmitButton loading={isSubmitting} loadingText={t("auth.sendingResetLink")}>
          {t("auth.sendResetLink")}
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
