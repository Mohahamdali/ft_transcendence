"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LockIcon, MailIcon } from "@/components/icons";
import {
  AuthCard,
  AuthDivider,
  Field,
  FortyTwoButton,
  Notice,
  SubmitButton,
  secondaryButtonClass,
} from "@/components/ui";
import { apiPost, errorText, notifyAuthChanged, tooManyRequests } from "@/lib/api";
import { TwoFactorCodeInput } from "@/components/two-factor-code-input";
import { useI18n } from "@/lib/i18n";

type Feedback = { type: "success" | "error"; message: string; values?: Record<string, number> } | null;

export default function LoginForm() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const justRegistered = searchParams.get("registered") === "1";
  const oauthFailed = searchParams.get("error") === "oauth";
  const accountDeleted = searchParams.get("deleted") === "1";
  const verified = searchParams.get("verified");
  const [step, setStep] = useState<"password" | "code">(
    searchParams.get("step") === "2fa" ? "code" : "password",
  );
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(
    oauthFailed
      ? { type: "error", message: "auth.oauthFailed" }
      : accountDeleted
        ? { type: "success", message: "auth.accountDeleted" }
        : verified === "1"
        ? { type: "success", message: "auth.emailVerified" }
        : verified === "0"
        ? { type: "error", message: "auth.emailVerifyFailed" }
        : justRegistered
        ? { type: "success", message: "auth.checkEmail" }
        : null,
  );
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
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
    setUnverifiedEmail(null);

    try {
      const { status, data, retryAfter } = await apiPost<{ two_factor_required?: boolean; email_not_verified?: boolean }>(
        "/api/users/login/",
        {
          email: fields.get("email"),
          password: fields.get("password"),
        },
      );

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

      if (status === 403 && data?.email_not_verified === true) {
        setUnverifiedEmail(String(fields.get("email") ?? ""));
        setFeedback({ type: "error", message: "auth.emailNotVerified" });
        return;
      }

      if (status === 429) {
        setFeedback({ type: "error", ...tooManyRequests(retryAfter) });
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
    if (useRecovery ? !recoveryCode.trim() : code.length !== 6) {
      setFeedback({ type: "error", message: "auth.codeRequired" });
      return;
    }

    requestPending.current = true;
    setIsSubmitting(true);
    setFeedback(null);

    try {
      const { status, data, retryAfter } = await apiPost(
        "/api/users/2fa/verify/",
        useRecovery ? { recovery_code: recoveryCode } : { code },
      );

      if (status === 200) {
        notifyAuthChanged();
        router.push("/");
        return;
      }

      if (status === 401) {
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

      setCode("");
      if (status === 429) {
        setFeedback({ type: "error", ...tooManyRequests(retryAfter) });
        return;
      }

      let message = "auth.verificationFailed";
      if (status === 400) message = "auth.invalidCode";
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

  async function resendVerification() {
    if (!unverifiedEmail || resending) return;
    setResending(true);
    try {
      const { status, retryAfter } = await apiPost("/api/users/verify-email/resend/", { email: unverifiedEmail });
      if (status === 200) {
        setUnverifiedEmail(null);
        setFeedback({ type: "success", message: "auth.verificationResent" });
      } else {
        setFeedback(
          status === 429
            ? { type: "error", ...tooManyRequests(retryAfter) }
            : { type: "error", message: "settings.genericError" },
        );
      }
    } catch {
      setFeedback({ type: "error", message: "auth.connectionFailed" });
    } finally {
      setResending(false);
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
          {useRecovery ? (
            <Field
              id="login-recovery-code"
              label={t("auth.recoveryCode")}
              icon={<LockIcon />}
              dir="ltr"
              autoComplete="off"
              autoFocus
              value={recoveryCode}
              onChange={(event) => setRecoveryCode(event.target.value)}
              disabled={isSubmitting}
            />
          ) : (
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
          )}
          <Notice feedback={feedback} />
          <SubmitButton loading={isSubmitting} loadingText={t("auth.verifying")}>
            {t("auth.verify")}
          </SubmitButton>
          <button
            type="button"
            onClick={() => {
              setUseRecovery((value) => !value);
              setFeedback(null);
            }}
            className="w-full text-center text-sm font-semibold text-brand-600 hover:underline"
          >
            {t(useRecovery ? "auth.useApp" : "auth.useRecovery")}
          </button>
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
        onChange={() => {
          if (feedback?.type === "error") setFeedback(null);
          setUnverifiedEmail(null);
        }}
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
        <div className="text-end text-sm">
          <Link href="/forgot-password" className="font-semibold text-brand-600 hover:underline">
            {t("auth.forgotPassword")}
          </Link>
        </div>
        <Notice feedback={feedback} />
        {unverifiedEmail && (
          <button
            type="button"
            onClick={resendVerification}
            disabled={resending}
            className={`${secondaryButtonClass} w-full`}
          >
            {resending ? t("auth.resendingVerification") : t("auth.resendVerification")}
          </button>
        )}
        <SubmitButton loading={isSubmitting} loadingText={t("auth.loggingIn")}>
          {t("auth.login")}
        </SubmitButton>
      </form>
      <AuthDivider />
      <FortyTwoButton disabled={isSubmitting} />
    </AuthCard>
  );
}
