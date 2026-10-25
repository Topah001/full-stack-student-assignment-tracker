"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client";
import { dueLabel, PRIORITY_META, STATUS_META, TYPE_ICONS, colorOf } from "@/lib/format";
import type { AssignmentRow, NotificationRow } from "@/lib/types";
import { ProgressBar, useToast } from "@/components/ui";

type Stats = {
  total: number;
  open: number;
  completed: number;
  overdue: number;
  dueThisWeek: number;
  completion: number;
  avgProgress: number;
  noteCount: number;
  quizCount: number;
  attemptCount: number;
  recall: number;
  hoursLeft: number;
};

export function OverviewBoard({
  stats,
  upcoming,
  workload,
  notifications,
}: {
  stats: Stats;
  upcoming: AssignmentRow[];
  workload: { code: string; name: string; color: string; open: number; total: number; avgProgress: number }[];
  notifications: NotificationRow[];
}) {
  const toast = useToast();
  const [items, setItems] = useState(upcoming);
  const [busy, setBusy] = useState<string | null>(null);
  const [localStats, setLocalStats] = useState(stats);

  const bump = async (assignment: AssignmentRow, delta: number) => {
    const next = Math.max(0, Math.min(100, assignment.progress + delta));
    const prevItems = items;
    const prevStats = localStats;
    setItems((list) =>
      list.map((row) => (row.id === assignment.id ? { ...row, progress: next, status: next >= 100 ? "submitted" : row.status } : row)),
    );
    setLocalStats((s) => ({
      ...s,
      avgProgress: Math.max(0, Math.min(100, Math.round(s.avgProgress + (next - assignment.progress) / Math.max(1, s.total)))),
      completion: delta > 0 && next >= 100 ? Math.round((s.completed + 1) / Math.max(1, s.total) * 100) : s.completion,
    }));
    setBusy(assignment.id);
    try {
      const data = await api<{ assignment: AssignmentRow }>(`/api/assignments/${assignment.id}`, {
        method: "PATCH",
        json: { progress: next, status: next >= 100 ? "submitted" : assignment.status === "todo" ? "in_progress" : undefined },
      });
      setItems((list) => list.map((row) => (row.id === assignment.id ? { ...row, ...data.assignment } : row)));
      toast.push(delta > 0 ? `${assignment.title} → ${next}%` : `${assignment.title} → ${next}%`, "success");
    } catch (error) {
      setItems(prevItems);
      setLocalStats(prevStats);
      toast.push(error instanceof Error ? error.message : "Update failed", "error");
    } finally {
      setBusy(null);
    }
  };

  const cards = [
    { label: "Open tasks", value: localStats.open, hint: `${localStats.total} tracked total`, accent: "from-indigo-500 to-violet-600", icon: "▤" },
    { label: "Completion rate", value: `${localStats.completion}%`, hint: `${localStats.completed} submitted or graded`, accent: "from-emerald-500 to-teal-600", icon: "◎" },
    { label: "Due this week", value: localStats.dueThisWeek, hint: `${localStats.overdue} overdue`, accent: "from-amber-500 to-orange-600", icon: "⏰" },
    { label: "Recall score", value: `${localStats.recall}%`, hint: `${localStats.attemptCount} test attempts`, accent: "from-sky-500 to-cyan-500", icon: "◉" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card, index) => (
          <div
            key={card.label}
            className="card animate-fade-up p-5"
            style={{ animationDelay: `${index * 60}ms` }}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</p>
                <p className="mt-2 text-3xl font-black tracking-tight text-slate-900">{card.value}</p>
              </div>
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${card.accent} text-sm text-white shadow-md`}>
                {card.icon}
              </span>
            </div>
            <p className="mt-3 text-xs text-slate-500">{card.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <section className="card animate-fade-up p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="section-title">Next up</h2>
              <p className="muted">Nudge progress inline — updates save instantly.</p>
            </div>
            <Link href="/dashboard/assignments" className="btn-secondary btn-sm">
              All assignments
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center">
                <p className="text-3xl">🎉</p>
                <p className="mt-2 text-sm font-semibold text-slate-800">Nothing on the horizon</p>
                <p className="mt-1 text-sm text-slate-500">Add an assignment to start tracking deadlines.</p>
                <Link href="/dashboard/assignments" className="btn-primary btn-sm mt-3">
                  Add assignment
                </Link>
              </div>
            ) : (
              items.map((assignment) => {
                const due = dueLabel(assignment.dueAt);
                const status = STATUS_META[assignment.status] ?? STATUS_META.todo;
                const priority = PRIORITY_META[assignment.priority] ?? PRIORITY_META.medium;
                const tone = due.tone === "overdue" ? "rose" : due.tone === "today" || due.tone === "soon" ? "amber" : "indigo";
                return (
                  <div key={assignment.id} className="rounded-xl border border-slate-200/80 bg-white p-3.5 transition hover:border-slate-300 hover:shadow-sm">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 text-lg">{TYPE_ICONS[assignment.type] ?? "📝"}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900">{assignment.title}</p>
                          <span className={`badge ${status.badge}`}>{status.label}</span>
                          <span className={`badge ${priority.badge}`}>{priority.label}</span>
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          {assignment.course ? (
                            <span className={`badge ${colorOf(assignment.course.color).chip}`}>{assignment.course.code}</span>
                          ) : null}
                          <span className={due.tone === "overdue" ? "font-semibold text-rose-600" : ""}>{due.text}</span>
                          <span>·</span>
                          <span>{assignment.estimatedHours}h estimated</span>
                        </p>
                        <div className="mt-2.5 flex items-center gap-3">
                          <ProgressBar value={assignment.progress} tone={tone} />
                          <span className="w-9 shrink-0 text-right text-xs font-semibold text-slate-600">{assignment.progress}%</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1.5">
                        <button
                          onClick={() => bump(assignment, 10)}
                          disabled={busy === assignment.id || assignment.progress >= 100}
                          className="btn-secondary btn-sm"
                          title="Progress +10%"
                        >
                          ▲
                        </button>
                        <button
                          onClick={() => bump(assignment, -10)}
                          disabled={busy === assignment.id || assignment.progress <= 0}
                          className="btn-secondary btn-sm"
                          title="Progress -10%"
                        >
                          ▼
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <div className="space-y-6">
          <section className="card animate-fade-up p-5">
            <h2 className="section-title">Module workload</h2>
            <p className="muted">Open tasks and average completion per course.</p>
            <div className="mt-4 space-y-3.5">
              {workload.length === 0 ? (
                <p className="text-sm text-slate-500">Add a course to see workload split.</p>
              ) : (
                workload.map((row) => {
                  const palette = colorOf(row.color);
                  return (
                    <div key={row.code}>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2 font-semibold text-slate-700">
                          <span className={`h-2 w-2 rounded-full ${palette.solid}`} />
                          {row.code}
                        </span>
                        <span className="text-slate-500">
                          {row.open} open · {row.avgProgress}%
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">{row.name}</p>
                      <div className="mt-1.5">
                        <ProgressBar value={row.avgProgress} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center">
              <Link href="/dashboard/notes" className="rounded-xl bg-slate-50 px-2 py-3 transition hover:bg-slate-100">
                <p className="text-lg font-bold text-slate-900">{localStats.noteCount}</p>
                <p className="text-[11px] text-slate-500">Notes</p>
              </Link>
              <Link href="/dashboard/tests" className="rounded-xl bg-slate-50 px-2 py-3 transition hover:bg-slate-100">
                <p className="text-lg font-bold text-slate-900">{localStats.quizCount}</p>
                <p className="text-[11px] text-slate-500">Tests</p>
              </Link>
              <Link href="/dashboard/resources" className="rounded-xl bg-slate-50 px-2 py-3 transition hover:bg-slate-100">
                <p className="text-lg font-bold text-slate-900">{localStats.hoursLeft}h</p>
                <p className="text-[11px] text-slate-500">Est. left</p>
              </Link>
            </div>
          </section>

          <section className="card animate-fade-up p-5">
            <div className="flex items-center justify-between">
              <h2 className="section-title">Activity feed</h2>
              <span className="badge bg-indigo-50 text-indigo-700">{notifications.length}</span>
            </div>
            <div className="mt-4 space-y-3">
              {notifications.length === 0 ? (
                <p className="text-sm text-slate-500">No activity yet.</p>
              ) : (
                notifications.slice(0, 6).map((item) => (
                  <Link key={item.id} href={item.href} className="flex items-start gap-3 rounded-xl px-2 py-2 transition hover:bg-slate-50">
                    <span className="mt-0.5 text-sm">
                      {item.type === "deadline" ? "⏰" : item.type === "quiz" ? "🧠" : item.type === "grade" ? "🏅" : item.type === "note" ? "✎" : "🚀"}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-800">{item.title}</span>
                      <span className="block text-xs text-slate-500">{item.body}</span>
                    </span>
                  </Link>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
