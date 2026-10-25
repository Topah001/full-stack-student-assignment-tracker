import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "StudyForge — Assignment tracker & note intelligence for students",
  description:
    "Track assignments, summarise lecture notes, auto-generate practice tests, and surface YouTube lessons for anything that needs more clarification.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen text-slate-900 antialiased">{children}</body>
    </html>
  );
}
