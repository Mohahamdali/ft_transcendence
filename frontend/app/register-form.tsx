"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { LockIcon, MailIcon, UserIcon } from "@/components/icons";
import { AuthCard, AuthDivider, Field, FortyTwoButton, Notice, SubmitButton } from "@/components/ui";
import { apiPost, errorText } from "@/lib/api";

type Feedback = { type: "success" | "error"; message: string } | null;

export default function RegisterForm() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const requestPending = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestPending.current) return;

    const form = event.currentTarget;
    const fields = new FormData(form);

    if (fields.get("password") !== fields.get("confirm")) {
      setFeedback({ type: "error", message: "Passwords do not match." });
      return;
    }

    requestPending.current = true;
    setIsSubmitting(true);
    setFeedback(null);

    try {
      const { status, data } = await apiPost("/api/users/register/", {
        username: fields.get("username"),
        email: fields.get("email"),
        password: fields.get("password"),
      });

      if (status === 201) {
        form.reset();
        setFeedback({ type: "success", message: "Account created. Redirecting to log in..." });
        window.setTimeout(() => router.push("/login?registered=1"), 900);
        return;
      }

      const error = errorText(data);
      let message = "Registration failed. Please try again.";

      if (status === 403) {
        message = "Security check failed. Please refresh the page and try again.";
      } else if (status === 409) {
        if (error === "Email already exists") {
          message = "This email is already registered. Try logging in instead.";
        } else if (error === "Username already exists") {
          message = "This username is already taken. Please choose another one.";
        } else {
          message = "This username or email is already in use.";
        }
      } else if (status === 400 && error) {
        message = error;
      }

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
      title="Create your account"
      subtitle="Join Connecta in a few seconds"
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-brand-600 hover:underline">
            Log in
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
          label="Username"
          icon={<UserIcon />}
          name="username"
          type="text"
          autoComplete="username"
          maxLength={150}
          required
          disabled={isSubmitting}
        />
        <Field
          id="register-email"
          label="Email"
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
          label="Password"
          icon={<LockIcon />}
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          disabled={isSubmitting}
          hint="At least 8 characters. Avoid common or all-numeric passwords."
        />
        <Field
          id="register-confirm"
          label="Confirm password"
          icon={<LockIcon />}
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          disabled={isSubmitting}
        />
        <Notice feedback={feedback} />
        <SubmitButton loading={isSubmitting} loadingText="Creating account...">
          Sign up
        </SubmitButton>
      </form>
      <AuthDivider />
      <FortyTwoButton label="Sign up with 42" disabled={isSubmitting} />
    </AuthCard>
  );
}
