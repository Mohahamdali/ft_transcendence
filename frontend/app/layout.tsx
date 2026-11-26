import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import Link from "next/link";

import Nav from "@/components/nav";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
});

export const metadata: Metadata = {
  title: "Connecta",
  description: "Connecta. Connect, share, belong.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={poppins.variable}>
      <body className="min-h-screen bg-brand-50 font-sans text-brand-900">

        {/* Background decoration */}
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        >
          <div className="absolute -left-40 -top-40 h-96 w-96 rounded-full bg-brand-200/60 blur-3xl" />

          <div className="absolute -bottom-40 -right-32 h-96 w-96 rounded-full bg-brand-400/20 blur-3xl" />
        </div>

        {/* Full width Navbar */}
        <Nav />

        {/* Main content */}
        <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-6xl flex-col px-4 sm:px-6">

          <main className="flex flex-1 flex-col justify-center py-8">
            {children}
          </main>

          <footer className="flex flex-wrap items-center justify-center gap-6 py-6 text-sm text-slate-500">
            <span>Connecta · Connect · Share · Belong</span>

            <Link
              href="/privacy"
              className="transition hover:text-brand-600"
            >
              Privacy
            </Link>

            <Link
              href="/terms"
              className="transition hover:text-brand-600"
            >
              Terms of Service
            </Link>
          </footer>

        </div>
      </body>
    </html>
  );
}