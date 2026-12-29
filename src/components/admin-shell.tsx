"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/client";
import { initials } from "@/lib/format";
import { ToastProvider } from "@/components/ui";

const NAV = [
  { href: "/admin", label: "Overview", icon: "◎", hint: "Platform health at a glance" },
  { href: "/admin/users", label: "Users", icon: "👥", hint: "Accounts, roles & access" },
  { href: "/admin/security", label: "Security monitor", icon: "🛡", hint: "Blocked attacks, bans & lockouts" },
  { href: "/admin/broadcast", label: "Announcements", icon: "📣", hint: "Message every student at once" },
  { href: "/admin/audit", label: "Audit log", icon: "🧾", hint: "Every admin action, recorded" },
  { href: "/admin/password", label: "Your password", icon: "🔑", hint: "Change your own sign-in password" },
];

export function AdminShell({ admin, children }: { admin: { name: string; email: string }; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => setMobileOpen(false), [pathname]);

  const active = NAV.find((item) => (item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href)));

  const signOut = async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.push("/login");
    router.refresh();
  };

  const sidebar = (
    <div className="flex h-full flex-col gap-6 bg-gradient-to-b from-slate-950 via-slate-900 to-rose-950 px-4 py-6 text-slate-300">
      <Link href="/admin" className="flex items-center gap-3 px-2">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-rose-500 text-lg font-black text-slate-950 shadow-lg">
          SF
        </span>
        <span>
          <span className="block text-sm font-bold tracking-tight text-white">StudyForge Admin</span>
          <span className="block text-[11px] text-slate-400">Platform control centre</span>
        </span>
      </Link>

      <nav className="flex flex-1 flex-col gap-1">
        {NAV.map((item) => {
          const isActive = active?.href === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                isActive ? "bg-white/12 text-white" : "text-slate-400 hover:bg-white/6 hover:text-white"
              }`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs ${
                  isActive ? "bg-gradient-to-br from-amber-300 to-rose-400 text-slate-950" : "bg-white/8"
                }`}
              >
                {item.icon}
              </span>
              <span className="flex-1">{item.label}</span>
              {isActive ? <span className="h-1.5 w-1.5 rounded-full bg-amber-300" /> : null}
            </Link>
          );
        })}
      </nav>

      <Link
        href="/dashboard"
        className="rounded-2xl bg-white/6 p-3 text-xs text-slate-300 ring-1 ring-white/10 transition hover:bg-white/10"
      >
        <span className="block font-semibold text-white">← Back to student app</span>
        <span className="mt-0.5 block text-slate-400">Your own dashboard, notes & inbox</span>
      </Link>

      <div className="flex items-center gap-3 rounded-2xl bg-white/6 p-3 ring-1 ring-white/10">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-rose-500 text-xs font-bold text-slate-950">
          {initials(admin.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-white">{admin.name}</p>
          <p className="truncate text-[11px] text-slate-400">{admin.email}</p>
        </div>
        <button onClick={signOut} title="Sign out" className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/10 hover:text-white">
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
            <div className="animate-pop absolute left-0 top-0 h-full w-[280px] shadow-2xl">{sidebar}</div>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="bg-gradient-to-r from-rose-600 to-amber-500 px-4 py-1.5 text-center text-[11px] font-semibold tracking-wide text-white">
            ADMIN MODE · actions here affect every account and are recorded in the audit log
          </div>
          <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
            <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
              <button className="btn-ghost btn-sm lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
                ☰
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">{active?.label ?? "Admin"}</h1>
                <p className="hidden truncate text-xs text-slate-500 sm:block">{active?.hint}</p>
              </div>
              <span className="badge bg-rose-50 text-rose-700 ring-1 ring-rose-100">🛡 Admin</span>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
        </div>
      </div>
    </ToastProvider>
  );
}
