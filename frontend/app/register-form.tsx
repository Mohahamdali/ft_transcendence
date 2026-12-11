"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LockIcon, MailIcon, UserIcon } from "@/components/icons";
import { AuthCard, AuthDivider, Field, FortyTwoButton, Notice, SubmitButton } from "@/components/ui";
import { apiPost, errorText, tooManyRequests } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type Feedback = { type: "success" | "error"; message: string; values?: Record<string, number> } | null;

export default function RegisterForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const requestPending = useRef(false);

  useEffect(() => {
    document.title = `${t("auth.signup")} · Connecta`;
  }, [t]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestPending.current) return;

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
      const { status, data, retryAfter } = await apiPost("/api/users/register/", {
        username: fields.get("username"),
        email: fields.get("email"),
        password: fields.get("password"),
      });

      if (status === 201) {
        form.reset();
        setFeedback({ type: "success", message: "auth.accountCreated" });
        window.setTimeout(() => router.push("/login?registered=1"), 900);
        return;
      }

      const error = errorText(data);
      let message = "auth.registrationFailed";

      if (status === 400 && error) {
        message = error;
      } else if (status === 403) {
        message = "auth.securityFailed";
      } else if (status === 429) {
        setFeedback({ type: "error", ...tooManyRequests(retryAfter) });
        return;
      } else if (status === 409) {
        if (error === "Email already exists") {
          message = "auth.emailExists";
        } else if (error === "Username already exists") {
          message = "auth.usernameExists";
        } else {
          message = "auth.emailOrUsernameExists";
        }
      }

      setFeedback({ type: "error", message });
    } catch {
      setFeedback({
        type: "error",
        message: "auth.connectionFailed",
      });
    } finally {
      requestPending.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <AuthCard
      title={t("auth.createAccount")}
      subtitle={t("auth.joinHint")}
      footer={
        <>
          {t("auth.hasAccount")}{" "}
          <Link href="/login" className="font-semibold text-brand-600 hover:underline">
            {t("auth.login")}
          </Link>
        </>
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
          id="register-username"
          label={t("auth.username")}
          icon={<UserIcon />}
          name="username"
          type="text"
          autoComplete="username"
          maxLength={150}
          pattern="[\p{L}\p{N}_.+\-]+"
          title={t("auth.usernameHint")}
          hint={t("auth.usernameHint")}
          required
          disabled={isSubmitting}
        />
        <Field
          id="register-email"
          label={t("auth.email")}
          icon={<MailIcon />}
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          disabled={isSubmitting}
        />
        <Field
          id="register-password"
          label={t("auth.password")}
          icon={<LockIcon />}
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          disabled={isSubmitting}
          hint={t("auth.passwordHint")}
        />
        <Field
          id="register-confirm"
          label={t("auth.confirmPassword")}
          icon={<LockIcon />}
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          disabled={isSubmitting}
        />
        <Notice feedback={feedback} />
        <SubmitButton loading={isSubmitting} loadingText={t("auth.creatingAccount")}>
          {t("auth.signup")}
        </SubmitButton>
      </form>
      <AuthDivider />
      <FortyTwoButton label={t("auth.signup42")} disabled={isSubmitting} />
    </AuthCard>
  );
}
