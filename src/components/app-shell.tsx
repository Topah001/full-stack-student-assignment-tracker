"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/client";
import { initials, relativeTime } from "@/lib/format";
import { ToastProvider, useToast } from "@/components/ui";

export type ShellUser = { id: string; name: string; email: string; program: string; institution: string; role: string };

export type TrialChip = {
  active: boolean;
  text: string;
  daysLeft: number;
  soon: boolean;
  guest: boolean;
  exempt: boolean;
};
export type ShellNotification = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string;
  read: boolean;
  createdAt: string;
};

const NAV = [
  { href: "/dashboard", label: "Overview", icon: "◎", hint: "Progress at a glance" },
  { href: "/dashboard/assignments", label: "Assignments", icon: "▤", hint: "Deadlines & status" },
  { href: "/dashboard/courses", label: "Courses", icon: "◆", hint: "Your modules" },
  { href: "/dashboard/notes", label: "Notes", icon: "✎", hint: "Summaries & key points" },
  { href: "/dashboard/tests", label: "Practice tests", icon: "◉", hint: "Auto-generated quizzes" },
  { href: "/dashboard/resources", label: "Lesson library", icon: "▷", hint: "YouTube explainers" },
  { href: "/dashboard/email", label: "Inbox & reminders", icon: "✉", hint: "Events, lectures & deadlines from your email" },
  { href: "/dashboard/settings", label: "Settings", icon: "⚙", hint: "Profile" },
];

const TYPE_ICON: Record<string, string> = {
  deadline: "⏰",
  progress: "🚀",
  grade: "🏅",
  quiz: "🧠",
  note: "✎",
  info: "✨",
};

export function AppShell({
  user,
  initialNotifications,
  initialUnread,
  trial,
  children,
}: {
  user: ShellUser;
  initialNotifications: ShellNotification[];
  initialUnread: number;
  trial?: TrialChip | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [items, setItems] = useState(initialNotifications);
  const [unread, setUnread] = useState(initialUnread);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    setBellOpen(false);
  }, [pathname]);

  // Escape closes the mobile menu, as it does the modal dialogs.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const refresh = async () => {
    try {
      const data = await api<{ notifications: ShellNotification[]; unread: number }>(
        "/api/notifications?sync=1",
      );
      setItems(data.notifications);
      setUnread(data.unread);
    } catch {
      /* silent */
    }
  };

  const markAll = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnread(0);
    try {
      await api("/api/notifications/read-all", { method: "POST" });
    } catch {
      toast.push("Could not update notifications", "error");
    }
  };

  const openNotification = async (notification: ShellNotification) => {
    setItems((prev) => prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n)));
    setUnread((count) => Math.max(0, count - (notification.read ? 0 : 1)));
    try {
      if (!notification.read) {
        await api(`/api/notifications/${notification.id}`, { method: "PATCH", json: { read: true } });
      }
    } catch {
      /* silent */
    }
    if (notification.href) router.push(notification.href);
  };

  const signOut = async () => {
    setSigningOut(true);
    await api("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.push("/login");
    router.refresh();
  };

  const active = NAV.find((item) =>
    item.href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(item.href),
  );

  const sidebar = (
    <div className="flex h-full flex-col gap-6 bg-gradient-to-b from-slate-950 via-slate-900 to-indigo-950 px-4 py-6 text-slate-300">
      <Link href="/dashboard" className="flex items-center gap-3 px-2">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-cyan-400 text-lg font-black text-slate-950 shadow-lg">
          SF
        </span>
        <span>
          <span className="block text-sm font-bold tracking-tight text-white">StudyForge</span>
          <span className="block text-[11px] text-slate-400">Student command centre</span>
        </span>
      </Link>

      <nav className="flex flex-1 flex-col gap-1">
        {NAV.map((item) => {
          const isActive = active?.href === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? "bg-white/12 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                  : "text-slate-400 hover:bg-white/6 hover:text-white"
              }`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs ${
                  isActive ? "bg-gradient-to-br from-indigo-400 to-cyan-400 text-slate-950" : "bg-white/8 text-slate-300"
                }`}
              >
                {item.icon}
              </span>
              <span className="flex-1">{item.label}</span>
              {isActive ? <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" /> : null}
            </Link>
          );
        })}
      </nav>

      {user.role === "admin" ? (
        <Link
          href="/admin"
          className="flex items-center gap-3 rounded-xl bg-gradient-to-r from-amber-400/15 to-rose-500/15 px-3 py-2.5 text-sm font-semibold text-amber-200 ring-1 ring-amber-300/30 transition hover:from-amber-400/25 hover:to-rose-500/25"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-rose-400 text-xs text-slate-950">🛡</span>
          Admin portal
        </Link>
      ) : null}

      <div className="rounded-2xl bg-white/6 p-4 ring-1 ring-white/10">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-cyan-300">Study tip</p>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
          Paste a lecture into <span className="font-semibold text-white">Notes</span>, then take the generated test
          within 24h — active recall beats re-reading by a wide margin.
        </p>
      </div>

      <div className="flex items-center gap-3 rounded-2xl bg-white/6 p-3 ring-1 ring-white/10">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-400 to-indigo-500 text-xs font-bold text-white">
          {initials(user.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-white">{user.name}</p>
          <p className="truncate text-[11px] text-slate-400">{user.email}</p>
        </div>
        <button
          onClick={signOut}
          disabled={signingOut}
          title="Sign out"
          aria-label="Sign out"
          className="rounded-lg px-2 py-1 text-xs text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          ⏻
        </button>
      </div>
    </div>
  );

  return (
    <ToastProvider>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 lg:block">{sidebar}</aside>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
            <div id="mobile-menu" role="dialog" aria-modal="true" aria-label="Main menu" className="animate-pop absolute left-0 top-0 h-full w-[280px] shadow-2xl">
              {sidebar}
            </div>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
            <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
              <button
                className="btn-ghost btn-sm lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                aria-expanded={mobileOpen}
                aria-controls="mobile-menu"
              >
                ☰
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                  {active?.label ?? "Dashboard"}
                </h1>
                <p className="hidden truncate text-xs text-slate-500 sm:block">{active?.hint ?? "Your study workspace"}</p>
              </div>

              <button
                onClick={refresh}
                className="btn-ghost btn-sm hidden sm:inline-flex"
                title="Re-scan deadlines"
              >
                ⟳ Sync
              </button>

              {trial && !trial.exempt ? (
                <Link
                  href="/trial"
                  className={`badge hidden ring-1 sm:inline-flex ${
                    trial.soon
                      ? "bg-amber-50 text-amber-700 ring-amber-200"
                      : trial.active
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : "bg-rose-50 text-rose-700 ring-rose-200"
                  }`}
                  title={
                    trial.guest
                      ? "3-day guest trial. Register to keep this workspace and get 30 days."
                      : "Free trial status, what happens at the end, and how to extend."
                  }
                >
                  ⏳ {trial.text}
                </Link>
              ) : null}

              <div className="relative">
                <button
                  onClick={() => setBellOpen((open) => !open)}
                  className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
                  aria-label="Notifications"
                >
                  🔔
                  {unread > 0 ? (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  ) : null}
                </button>

                {bellOpen ? (
                  <div className="animate-pop absolute right-0 top-11 z-40 w-[min(400px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Notifications</p>
                        <p className="text-[11px] text-slate-500">Progress, deadlines & study nudges</p>
                      </div>
                      <button onClick={markAll} className="btn-secondary btn-sm">
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-[60vh] overflow-y-auto">
                      {items.length === 0 ? (
                        <p className="px-4 py-10 text-center text-sm text-slate-500">
                          Nothing yet — deadlines and quiz scores land here.
                        </p>
                      ) : (
                        items.map((item) => (
                          <button
                            key={item.id}
                            onClick={() => openNotification(item)}
                            className={`flex w-full items-start gap-3 border-b border-slate-50 px-4 py-3 text-left transition hover:bg-slate-50 ${
                              item.read ? "" : "bg-indigo-50/40"
                            }`}
                          >
                            <span className="mt-0.5 text-base">{TYPE_ICON[item.type] ?? "✨"}</span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-2">
                                <span className="truncate text-sm font-semibold text-slate-900">{item.title}</span>
                                {item.read ? null : <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />}
                              </span>
                              <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{item.body}</span>
                              <span className="mt-1 block text-[10px] uppercase tracking-wide text-slate-400">
                                {relativeTime(item.createdAt)}
                              </span>
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </header>

          <main
            className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-6 sm:px-6 sm:py-8"
            onClick={() => (bellOpen ? setBellOpen(false) : undefined)}
          >
            {children}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
