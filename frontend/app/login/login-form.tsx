"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LockIcon, MailIcon } from "@/components/icons";
import { AuthCard, AuthDivider, Field, FortyTwoButton, Notice, SubmitButton } from "@/components/ui";
import { apiPost, errorText, notifyAuthChanged } from "@/lib/api";
import { TwoFactorCodeInput } from "@/components/two-factor-code-input";
import { useI18n } from "@/lib/i18n";

type Feedback = { type: "success" | "error"; message: string } | null;

export default function LoginForm() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const justRegistered = searchParams.get("registered") === "1";
  const oauthFailed = searchParams.get("error") === "oauth";
  const accountDeleted = searchParams.get("deleted") === "1";
  const [step, setStep] = useState<"password" | "code">(
    searchParams.get("step") === "2fa" ? "code" : "password",
  );
  const [code, setCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(
    oauthFailed
      ? { type: "error", message: "auth.oauthFailed" }
      : accountDeleted
        ? { type: "success", message: "auth.accountDeleted" }
        : justRegistered
        ? { type: "success", message: "auth.accountReady" }
        : null,
  );
  const requestPending = useRef(false);

  useEffect(() => {
    document.title = `${t("auth.login")} · Connecta`;
  }, [t]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestPending.current) return;

    const fields = new FormData(event.currentTarget);

    requestPending.current = true;
    setIsSubmitting(true);
    setFeedback(null);

    try {
      const { status, data } = await apiPost<{ two_factor_required?: boolean }>("/api/users/login/", {
        email: fields.get("email"),
        password: fields.get("password"),
      });

      if (status === 200 && data?.two_factor_required === true) {
        setStep("code");
        setCode("");
        return;
      }

      if (status === 200) {
        notifyAuthChanged();
        router.push("/");
        return;
      }

      let message = "auth.loginFailed";
      if (status === 401) message = "auth.wrongCredentials";
      else if (status === 400) message = "auth.fillCredentials";
      else if (status === 403) message = "auth.securityFailed";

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

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestPending.current) return;
    if (code.length !== 6) {
      setFeedback({ type: "error", message: "auth.codeRequired" });
      return;
    }

    requestPending.current = true;
    setIsSubmitting(true);
    setFeedback(null);

    try {
      const { status, data } = await apiPost("/api/users/2fa/verify/", { code });

      if (status === 200) {
        notifyAuthChanged();
        router.push("/");
        return;
      }

      if (status === 401) {
        // Pending login expired or too many attempts: back to the password step.
        setStep("password");
        setCode("");
        setFeedback({
          type: "error",
          message: errorText(data) === "Too many attempts. Login again"
            ? "auth.tooManyCodes"
            : "auth.verificationExpired",
        });
        return;
      }

      let message = "auth.verificationFailed";
      if (status === 400) message = "auth.invalidCode";
      else if (status === 403) message = "auth.securityFailed";
      setCode("");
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

  if (step === "code") {
    return (
      <AuthCard
        title={t("auth.twoFactor")}
        subtitle={t("auth.twoFactorHint")}
        footer={
          <button
            type="button"
            onClick={() => {
              setStep("password");
              setCode("");
              setFeedback(null);
              router.replace("/login");
            }}
            className="font-semibold text-brand-600 hover:underline"
          >
            {t("auth.backToLogin")}
          </button>
        }
      >
        <form onSubmit={handleVerify} aria-busy={isSubmitting} className="space-y-5">
          <TwoFactorCodeInput
            id="login-2fa-code"
            value={code}
            onChange={(value) => {
              setCode(value);
              if (feedback?.type === "error") setFeedback(null);
            }}
            disabled={isSubmitting}
            autoFocus
          />
          <Notice feedback={feedback} />
          <SubmitButton loading={isSubmitting} loadingText={t("auth.verifying")}>
            {t("auth.verify")}
          </SubmitButton>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t("auth.welcome")}
      subtitle={t("auth.loginHint")}
      footer={
        <>
          {t("auth.noAccount")}{" "}
          <Link href="/register" className="font-semibold text-brand-600 hover:underline">
            {t("auth.signup")}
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
          id="login-email"
          label={t("auth.email")}
          icon={<MailIcon />}
          name="email"
          type="email"
          autoComplete="email"
          required
          disabled={isSubmitting}
        />
        <Field
          id="login-password"
          label={t("auth.password")}
          icon={<LockIcon />}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={isSubmitting}
        />
        <Notice feedback={feedback} />
        <SubmitButton loading={isSubmitting} loadingText={t("auth.loggingIn")}>
          {t("auth.login")}
        </SubmitButton>
      </form>
      <AuthDivider />
      <FortyTwoButton disabled={isSubmitting} />
    </AuthCard>
  );
}
