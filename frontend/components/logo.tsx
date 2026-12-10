import Link from "next/link";

export function LogoMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="connecta-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f5ef0" />
          <stop offset="1" stopColor="#7c6cf2" />
        </linearGradient>
      </defs>
      <path
        fillRule="evenodd"
        d="M5 61C5 44 16 32 31 32s26 12 26 29H44.5c0-8.5-6-15-13.5-15s-13.5 6.5-13.5 15Z"
        fill="url(#connecta-body)"
      />
      <circle cx="21" cy="17" r="10" fill="#1f4fe0" />
      <circle cx="42" cy="23" r="7.5" fill="#7c6cf2" />
      <path d="M52 0l2.2 6.3 6.3 2.2-6.3 2.2L52 17l-2.2-6.3-6.3-2.2 6.3-2.2Z" fill="#2f5ef0" />
    </svg>
  );
}

export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  const large = size === "lg";
  return (
    <Link href="/" prefetch={false} className="inline-flex items-center gap-2.5" aria-label="Connecta home">
      <LogoMark className={large ? "h-14 w-14" : "h-9 w-9"} />
      <span
        className={`font-bold tracking-tight text-brand-900 ${large ? "text-4xl" : "text-xl"}`}
      >
        Connecta
      </span>
    </Link>
  );
}
