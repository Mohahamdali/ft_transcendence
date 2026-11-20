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

export function Avatar({ name, className = "h-10 w-10 text-base" }: { name: string; className?: string }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-brand-100 font-bold uppercase text-brand-600 ring-4 ring-white ${className}`}
    >
      {name.slice(0, 1)}
    </span>
  );
}
