import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import SocialLayout from "@/components/social-layout";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "Connecta",
  description: "Connecta. Connect, share, belong.",
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#f5f5f7" };

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Reading the request makes pages render per visit, which the script nonce needs.
  await headers();

  return (
    <html lang="en" dir="ltr">
      <body className="min-h-screen bg-slate-50 font-sans text-brand-900">
        <I18nProvider>
          <SocialLayout>{children}</SocialLayout>
        </I18nProvider>
      </body>
    </html>
  );
}
