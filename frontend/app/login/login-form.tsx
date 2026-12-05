"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { LockIcon, MailIcon } from "@/components/icons";
import { AuthCard, AuthDivider, Field, FortyTwoButton, Notice, SubmitButton } from "@/components/ui";
import { apiPost, errorText, notifyAuthChanged } from "@/lib/api";
import { TwoFactorCodeInput } from "@/components/two-factor-code-input";

type Feedback = { type: "success" | "error"; message: string } | null;

export default function LoginForm() {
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
      ? { type: "error", message: "42 sign-in failed. Please try again." }
      : accountDeleted
        ? { type: "success", message: "Your account was deleted. Goodbye!" }
        : justRegistered
        ? { type: "success", message: "Your account is ready. Log in to continue." }
        : null,
  );
  const requestPending = useRef(false);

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

      let message = "Login failed. Please try again.";
      if (status === 401) message = "Wrong email or password.";
      else if (status === 400) message = "Please fill in your email and password.";
      else if (status === 403) message = "Security check failed. Please refresh the page and try again.";

      setFeedback({ type: "error", message });
    } catch {
      setFeedback({
        type: "error",
        message: "Can't reach the server. Check your connection and try again.",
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
      setFeedback({ type: "error", message: "Enter the 6-digit code from your authenticator app." });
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
            ? "Too many wrong codes. Please log in again."
            : "Your verification expired. Please log in again.",
        });
        return;
      }

      let message = "Verification failed. Please try again.";
      if (status === 400) message = "That code is not correct. Check your app and try again.";
      else if (status === 403) message = "Security check failed. Please refresh the page and try again.";
      setCode("");
      setFeedback({ type: "error", message });
    } catch {
      setFeedback({
        type: "error",
        message: "Can't reach the server. Check your connection and try again.",
      });
    } finally {
      requestPending.current = false;
      setIsSubmitting(false);
    }
  }

  if (step === "code") {
    return (
      <AuthCard
        title="Two-factor authentication"
        subtitle="Enter the 6-digit code from your authenticator app"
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
            Back to log in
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
          <SubmitButton loading={isSubmitting} loadingText="Verifying...">
            Verify
          </SubmitButton>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Welcome back!"
      subtitle="Log in to continue"
      footer={
        <>
          Don't have an account?{" "}
          <Link href="/register" className="font-semibold text-brand-600 hover:underline">
            Sign up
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
          label="Email"
          icon={<MailIcon />}
          name="email"
          type="email"
          autoComplete="email"
          required
          disabled={isSubmitting}
        />
        <Field
          id="login-password"
          label="Password"
          icon={<LockIcon />}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={isSubmitting}
        />
        <Notice feedback={feedback} />
        <SubmitButton loading={isSubmitting} loadingText="Logging in...">
          Log in
        </SubmitButton>
      </form>
      <AuthDivider />
      <FortyTwoButton disabled={isSubmitting} />
    </AuthCard>
  );
}
