"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { LockIcon, MailIcon } from "@/components/icons";
import { AuthCard, AuthDivider, Field, FortyTwoButton, Notice, SubmitButton } from "@/components/ui";
import { apiPost, notifyAuthChanged } from "@/lib/api";

type Feedback = { type: "success" | "error"; message: string } | null;

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const justRegistered = searchParams.get("registered") === "1";
  const oauthFailed = searchParams.get("error") === "oauth";
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(
    oauthFailed
      ? { type: "error", message: "42 sign-in failed. Please try again." }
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
      const { status } = await apiPost("/api/users/login/", {
        email: fields.get("email"),
        password: fields.get("password"),
      });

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
