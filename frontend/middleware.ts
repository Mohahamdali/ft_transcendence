import { NextResponse, type NextRequest } from "next/server";

/** Security headers for every page. Only scripts carrying this request's nonce may run. */
export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const host = request.headers.get("host") ?? "";
  const development = process.env.NODE_ENV !== "production";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    // Older Safari does not count WebSockets as 'self'.
    `connect-src 'self'${/^[\w.:[\]-]+$/.test(host) ? ` wss://${host}` : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:jpg|jpeg|png|svg|ico|webp)$).*)"],
};
