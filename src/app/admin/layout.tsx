import type { ReactNode } from "react";
import type { Metadata } from "next";
import { ensureSeeded } from "@/db/seed";
import { requireAdminPage } from "@/lib/admin";
import { AdminShell } from "@/components/admin-shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Admin · StudyForge",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await ensureSeeded();
  const admin = await requireAdminPage();
  return <AdminShell admin={{ name: admin.name, email: admin.email }}>{children}</AdminShell>;
}
