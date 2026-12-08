import type { Metadata } from "next";
import SocialLayout from "@/components/social-layout";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "Connecta",
  description: "Connecta. Connect, share, belong.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" dir="ltr">
      <body className="min-h-screen bg-slate-50 font-sans text-brand-900">
        <I18nProvider>
          <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
            <div className="absolute -left-40 -top-40 h-96 w-96 rounded-full bg-brand-200/60 blur-3xl" />
            <div className="absolute -bottom-40 -right-32 h-96 w-96 rounded-full bg-brand-400/20 blur-3xl" />
          </div>
          <SocialLayout>{children}</SocialLayout>
        </I18nProvider>
      </body>
    </html>
  );
}
