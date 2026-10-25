import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ensureSeeded } from "@/db/seed";
import { getSessionUser } from "@/lib/auth";
import { listNotifications } from "@/lib/notifications";
import { trialChipText, trialStatus } from "@/lib/trial";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await ensureSeeded();
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const trial = trialStatus(user);
  if (trial.expired) redirect("/trial");

  const notifications = await listNotifications(user.id, 25);

  return (
    <AppShell
      user={{ id: user.id, name: user.name, email: user.email, program: user.program, institution: user.institution, role: user.role }}
      initialNotifications={notifications.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        href: n.href,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
      }))}
      initialUnread={notifications.filter((n) => !n.read).length}
      trial={{
        active: trial.active,
        text: trialChipText(trial),
        daysLeft: trial.daysLeft,
        soon: trial.soon,
        guest: trial.kind === "guest",
        exempt: trial.exempt,
      }}
    >
      {children}
    </AppShell>
  );
}
