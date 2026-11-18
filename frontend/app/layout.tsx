import type { Metadata } from "next";
import "./globals.css";
import AppShell from "@/components/friends/AppShell";

export const metadata: Metadata = {
  title: "Mini Facebook",
  description: "Mini Facebook, un réseau social étudiant.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body className="min-h-screen bg-slate-950 font-sans"><AppShell>{children}</AppShell></body></html>;
}
