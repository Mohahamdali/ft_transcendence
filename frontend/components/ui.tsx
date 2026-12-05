"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { EyeIcon, EyeOffIcon } from "./icons";
import { LogoMark } from "./logo";

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section
      aria-labelledby="auth-title"
      className="mx-auto w-full max-w-md rounded-3xl bg-white p-8 shadow-xl shadow-brand-900/10 ring-1 ring-brand-100 sm:p-10"
    >
      <div className="mb-8 flex flex-col items-center text-center">
        <LogoMark className="h-16 w-16" />
        <p className="mt-2 text-3xl font-bold tracking-tight text-brand-900">Connecta</p>
        <h1 id="auth-title" className="mt-5 text-lg font-semibold text-brand-900">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
      </div>
      {children}
      {footer && <div className="mt-8 text-center text-sm text-slate-500">{footer}</div>}
    </section>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  id: string;
  icon: ReactNode;
  hint?: string;
};

export function Field({ label, hint, id, icon, type, ...props }: FieldProps) {
  const isPassword = type === "password";
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15">
        <span className="text-slate-400">{icon}</span>
        <input
          id={id}
          type={isPassword && visible ? "text" : type}
          placeholder={label}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="min-w-0 flex-1 bg-transparent py-3.5 text-sm text-brand-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            className="text-slate-400 hover:text-brand-600"
          >
            {visible ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 px-1 text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}

export function SubmitButton({
  loading,
  children,
  loadingText,
}: {
  loading: boolean;
  children: ReactNode;
  loadingText: string;
}) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full rounded-xl bg-brand-600 px-4 py-3.5 font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-500/30 disabled:cursor-wait disabled:opacity-70"
    >
      {loading ? loadingText : children}
    </button>
  );
}

export function Notice({
  feedback,
}: {
  feedback: { type: "success" | "error"; message: string } | null;
}) {
  if (!feedback) return <p role="status" className="sr-only" />;
  const isError = feedback.type === "error";
  return (
    <p
      role={isError ? "alert" : "status"}
      className={`rounded-xl px-4 py-3 text-sm ${
        isError ? "bg-red-50 text-red-700 ring-1 ring-red-200" : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
      }`}
    >
      {feedback.message}
    </p>
  );
}

export function Avatar({
  name,
  src,
  className = "h-10 w-10 text-base",
}: {
  name: string;
  src?: string | null;
  className?: string;
}) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        className={`shrink-0 rounded-full object-cover ring-4 ring-white ${className}`}
      />
    );
  }
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-brand-100 font-bold uppercase text-brand-600 ring-4 ring-white ${className}`}
    >
      {name.slice(0, 1)}
    </span>
  );
}

/* Shared class names so every page uses the same Connecta look. */
export const cardClass =
  "rounded-2xl border border-slate-200 bg-white";

export const primaryButtonClass =
  "inline-flex items-center justify-center rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-500/30 disabled:cursor-not-allowed disabled:opacity-60";

export const secondaryButtonClass =
  "inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-brand-900 transition hover:border-brand-200 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-60";

export const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-brand-900 placeholder:text-slate-400 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15 disabled:bg-brand-50 disabled:text-slate-500";

export function PageLoading({ label }: { label: string }) {
  return (
    <div className="mx-auto flex min-h-72 w-full max-w-5xl items-center justify-center px-4">
      <div className="flex items-center gap-3 rounded-2xl bg-white/80 px-5 py-4 text-sm font-medium text-slate-600 shadow-lg shadow-brand-900/5 ring-1 ring-brand-100">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
        {label}
      </div>
    </div>
  );
}

<<<<<<< HEAD
export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
      {children}
    </p>
  );
}

=======
>>>>>>> 49b4e27 (feat(users): add TOTP two-factor authentication)
export const FT_LOGIN_URL = "/api/users/auth/42/login/";

export function AuthDivider() {
  return (
    <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wide text-slate-400">
      <span className="h-px flex-1 bg-slate-200" />
      or
      <span className="h-px flex-1 bg-slate-200" />
    </div>
  );
}

<<<<<<< HEAD
=======
export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
      {children}
    </p>
  );
}

>>>>>>> 49b4e27 (feat(users): add TOTP two-factor authentication)
export function FortyTwoButton({ label = "Continue with 42", disabled = false }: { label?: string; disabled?: boolean }) {
  const [redirecting, setRedirecting] = useState(false);
  const inactive = disabled || redirecting;

  return (
    <a
      href={FT_LOGIN_URL}
      onClick={(event) => {
        if (inactive) {
          event.preventDefault();
          return;
        }
        setRedirecting(true);
      }}
      aria-disabled={inactive}
      className={`flex w-full items-center justify-center gap-3 rounded-xl border border-slate-900 bg-slate-900 px-4 py-3.5 font-semibold text-white transition hover:bg-black focus:outline-none focus:ring-4 focus:ring-slate-400/40 ${
        inactive ? "pointer-events-none opacity-70" : ""
      }`}
    >
      <svg viewBox="0 0 57 40" className="h-4 w-auto" fill="currentColor" aria-hidden>
        <path d="M0 23.53h21.08V31.6h10.55V15.47H10.55L31.63 0H21.08L0 15.47z" />
        <path d="M35.15 7.97 42.98 0h-7.83zM42.98 7.97 35.15 15.47v8.06h7.83v-8.06l7.83-7.5V0h-7.83zM50.81 15.47l-7.83 8.06h7.83z" />
      </svg>
      {redirecting ? "Redirecting to 42..." : label}
    </a>
  );
}
