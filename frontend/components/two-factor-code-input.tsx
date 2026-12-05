"use client";

import { inputClass } from "./ui";

/* A single 6-digit input for authenticator codes. Keeps only digits. */
export function TwoFactorCodeInput({
  id,
  value,
  onChange,
  disabled = false,
  autoFocus = false,
}: {
  id: string;
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="sr-only">
        6-digit code
      </label>
      <input
        id={id}
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        placeholder="123456"
        required
        autoFocus={autoFocus}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 6))}
        className={`${inputClass} text-center font-mono text-2xl tracking-[0.5em]`}
      />
    </div>
  );
}
