"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { relativeTime } from "@/lib/format";
import type { EmailRow, ReminderRow } from "@/lib/types";
import { ConfirmButton, EmptyState, Modal, Spinner, useToast } from "@/components/ui";

const CATEGORY_META: Record<string, { label: string; icon: string; chip: string }> = {
  exam: { label: "Exam", icon: "📝", chip: "bg-rose-50 text-rose-700" },
  deadline: { label: "Deadline", icon: "⏳", chip: "bg-amber-50 text-amber-700" },
  lecture: { label: "Lecture", icon: "🎓", chip: "bg-indigo-50 text-indigo-700" },
  event: { label: "Event", icon: "🎟️", chip: "bg-violet-50 text-violet-700" },
  booking: { label: "Booking", icon: "📍", chip: "bg-sky-50 text-sky-700" },
  general: { label: "Update", icon: "📰", chip: "bg-slate-100 text-slate-600" },
  custom: { label: "Personal", icon: "📌", chip: "bg-emerald-50 text-emerald-700" },
};

const IMPORTANCE_META: Record<string, string> = {
  high: "bg-rose-500",
  medium: "bg-amber-400",
  low: "bg-slate-300",
};

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatWhen(iso: string, allDay = false) {
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(allDay ? {} : { hour: "numeric", minute: "2-digit" }),
  });
}

function dayHeading(iso: string) {
  const date = new Date(iso);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const diff = Math.floor((date.getTime() - start.getTime()) / 86_400_000);
  if (diff < 0) return "Earlier";
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function EmailCenter({
  initialEmails,
  initialReminders,
}: {
  initialEmails: EmailRow[];
  initialReminders: ReminderRow[];
}) {
  const toast = useToast();
  const router = useRouter();
  const [emails, setEmails] = useState(initialEmails);
  const [reminders, setReminders] = useState(initialReminders);
  const [filter, setFilter] = useState("all");
  const [syncing, setSyncing] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pasteForm, setPasteForm] = useState({ fromAddress: "", subject: "", body: "" });
  const [reminderForm, setReminderForm] = useState({ title: "", startsAt: "", location: "", details: "", kind: "custom" });
  const [showDone, setShowDone] = useState(false);
  const autoSynced = useRef(false);

  const reload = async () => {
    const [mail, rem] = await Promise.all([
      api<{ emails: EmailRow[] }>("/api/email"),
      api<{ reminders: ReminderRow[] }>("/api/reminders"),
    ]);
    setEmails(mail.emails);
    setReminders(rem.reminders);
  };

  const sync = async (silent = false) => {
    setSyncing(true);
    try {
      const result = await api<{ fetched: number; analysed: number; remindersCreated: number }>("/api/email/sync", {
        method: "POST",
        json: { tzOffset: new Date().getTimezoneOffset() },
      });
      await reload();
      router.refresh();
      if (!silent || result.analysed) {
        toast.push(
          result.analysed
            ? `Analysed ${result.analysed} new email(s) · ${result.remindersCreated} reminder(s) added`
            : "Inbox is up to date — no new mail.",
          result.analysed ? "success" : "info",
        );
      }
    } catch (err) {
      if (!silent) toast.push(err instanceof Error ? err.message : "Sync failed", "error");
    } finally {
      setSyncing(false);
    }
  };

  // First visit with an empty inbox: pull mail automatically.
  useEffect(() => {
    if (!autoSynced.current && initialEmails.length === 0) {
      autoSynced.current = true;
      void sync(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: emails.length };
    for (const e of emails) map[e.category] = (map[e.category] ?? 0) + 1;
    return map;
  }, [emails]);

  const visibleEmails = emails.filter((e) => filter === "all" || e.category === filter);

  const groupedReminders = useMemo(() => {
    const now = Date.now() - 60 * 60 * 1000;
    const list = reminders
      .filter((r) => (showDone ? true : !r.done))
      .filter((r) => showDone || new Date(r.startsAt).getTime() >= now)
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
    const groups = new Map<string, ReminderRow[]>();
    for (const r of list) {
      const key = dayHeading(r.startsAt);
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return [...groups.entries()];
  }, [reminders, showDone]);

  const upcomingCount = reminders.filter((r) => !r.done && new Date(r.startsAt).getTime() > Date.now()).length;
  const highCount = emails.filter((e) => e.importance === "high").length;

  const toggleReminder = async (reminder: ReminderRow) => {
    const previous = reminders;
    setReminders((list) => list.map((r) => (r.id === reminder.id ? { ...r, done: !r.done } : r)));
    try {
      await api(`/api/reminders/${reminder.id}`, { method: "PATCH", json: { done: !reminder.done } });
    } catch (err) {
      setReminders(previous);
      toast.push(err instanceof Error ? err.message : "Update failed", "error");
    }
  };

  const deleteReminder = async (reminder: ReminderRow) => {
    const previous = reminders;
    setReminders((list) => list.filter((r) => r.id !== reminder.id));
    try {
      await api(`/api/reminders/${reminder.id}`, { method: "DELETE" });
    } catch (err) {
      setReminders(previous);
      toast.push(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const archiveEmail = async (email: EmailRow) => {
    const previous = emails;
    setEmails((list) => list.filter((e) => e.id !== email.id));
    try {
      await api(`/api/email/${email.id}`, { method: "PATCH", json: { archived: true } });
      toast.push("Email archived", "info");
    } catch (err) {
      setEmails(previous);
      toast.push(err instanceof Error ? err.message : "Archive failed", "error");
    }
  };

  const deleteEmail = async (email: EmailRow) => {
    const previous = emails;
    setEmails((list) => list.filter((e) => e.id !== email.id));
    try {
      await api(`/api/email/${email.id}`, { method: "DELETE" });
      toast.push("Email deleted (reminders kept)", "info");
    } catch (err) {
      setEmails(previous);
      toast.push(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const submitPaste = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await api<{ email: EmailRow; reminders: number }>("/api/email", {
        method: "POST",
        json: { ...pasteForm, tzOffset: new Date().getTimezoneOffset() },
      });
      setPasteOpen(false);
      setPasteForm({ fromAddress: "", subject: "", body: "" });
      await reload();
      router.refresh();
      setExpanded(data.email.id);
      toast.push(
        data.reminders
          ? `Analysed — ${data.reminders} reminder(s) added to your notebook`
          : "Analysed — no date found, so no reminder was created",
        data.reminders ? "success" : "info",
      );
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Analysis failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const submitReminder = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const tempId = `temp-${Date.now()}`;
    const startsAt = new Date(reminderForm.startsAt).toISOString();
    const optimistic: ReminderRow = {
      id: tempId,
      emailId: null,
      courseId: null,
      kind: reminderForm.kind,
      title: reminderForm.title,
      details: reminderForm.details,
      location: reminderForm.location,
      startsAt,
      done: false,
    };
    const previous = reminders;
    setReminders((list) => [...list, optimistic]);
    setReminderOpen(false);
    try {
      const data = await api<{ reminder: ReminderRow }>("/api/reminders", {
        method: "POST",
        json: { ...reminderForm, startsAt },
      });
      setReminders((list) => list.map((r) => (r.id === tempId ? data.reminder : r)));
      setReminderForm({ title: "", startsAt: "", location: "", details: "", kind: "custom" });
      toast.push("Reminder added — you'll be notified when it's close");
    } catch (err) {
      setReminders(previous);
      toast.push(err instanceof Error ? err.message : "Could not add reminder", "error");
    } finally {
      setBusy(false);
    }
  };

  const openReminderModal = () => {
    const soon = new Date(Date.now() + 60 * 60 * 1000);
    soon.setMinutes(0, 0, 0);
    setReminderForm((f) => ({
      ...f,
      startsAt: f.startsAt || `${soon.getFullYear()}-${pad(soon.getMonth() + 1)}-${pad(soon.getDate())}T${pad(soon.getHours())}:00`,
    }));
    setReminderOpen(true);
  };

  return (
    <div className="space-y-5">
      <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        <span className="font-semibold">Demo inbox.</span> These messages are samples. StudyForge can&apos;t read your real
        university email yet. Use <span className="font-semibold">Paste email</span> to analyse one of your own.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Emails analysed", value: emails.length, hint: "From the demo inbox + pasted mail", icon: "✉", tone: "from-indigo-500 to-violet-600" },
          { label: "Needs attention", value: highCount, hint: "Exams, deadlines & changes", icon: "!", tone: "from-rose-500 to-orange-500" },
          { label: "Upcoming reminders", value: upcomingCount, hint: "Lectures, exams & events", icon: "⏰", tone: "from-emerald-500 to-teal-600" },
        ].map((card) => (
          <div key={card.label} className="card animate-fade-up p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</p>
                <p className="mt-2 text-3xl font-black tracking-tight text-slate-900">{card.value}</p>
              </div>
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${card.tone} text-sm font-bold text-white shadow-md`}>
                {card.icon}
              </span>
            </div>
            <p className="mt-3 text-xs text-slate-500">{card.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        {/* ------------------------------ Inbox ------------------------------ */}
        <section className="space-y-3">
          <div className="card flex flex-wrap items-center gap-2 p-3">
            <div className="no-scrollbar flex flex-1 gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
              {["all", "exam", "deadline", "lecture", "event", "booking", "general"].map((key) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    filter === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {key === "all" ? "All" : CATEGORY_META[key].label}
                  <span className="ml-1 text-[10px] text-slate-400">{counts[key] ?? 0}</span>
                </button>
              ))}
            </div>
            <button onClick={() => setPasteOpen(true)} className="btn-secondary btn-sm">
              + Paste email
            </button>
            <button onClick={() => sync(false)} className="btn-primary btn-sm" disabled={syncing}>
              {syncing ? <Spinner className="h-3.5 w-3.5" /> : "⟳"} Refresh demo inbox
            </button>
          </div>

          {syncing && emails.length === 0 ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="card space-y-3 p-4">
                  <div className="skeleton h-4 w-1/2 rounded-lg" />
                  <div className="skeleton h-3 w-full rounded-lg" />
                  <div className="skeleton h-3 w-2/3 rounded-lg" />
                </div>
              ))}
            </div>
          ) : visibleEmails.length === 0 ? (
            <EmptyState
              icon="✉"
              title={emails.length ? "No emails in this category" : "Your inbox hasn't been analysed yet"}
              description={
                emails.length
                  ? "Switch tabs to see other messages."
                  : "Refresh the demo inbox, or paste any email. StudyForge pulls out dates, rooms and action items and turns them into reminders."
              }
              action={
                emails.length ? null : (
                  <button className="btn-primary" onClick={() => sync(false)} disabled={syncing}>
                    Refresh demo inbox
                  </button>
                )
              }
            />
          ) : (
            visibleEmails.map((email) => {
              const meta = CATEGORY_META[email.category] ?? CATEGORY_META.general;
              const x = email.extracted;
              const open = expanded === email.id;
              return (
                <article key={email.id} className="card animate-fade-up overflow-hidden">
                  <button onClick={() => setExpanded(open ? null : email.id)} className="flex w-full items-start gap-3 p-4 text-left">
                    <span className="relative mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-lg ring-1 ring-slate-100">
                      {meta.icon}
                      <span className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${IMPORTANCE_META[email.importance] ?? IMPORTANCE_META.low}`} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{email.subject}</span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {email.fromName ? `${email.fromName} · ` : ""}
                        {email.fromAddress} · {relativeTime(email.receivedAt)}
                        {email.provider === "manual" ? " · pasted" : ""}
                      </span>
                      <span className="mt-2 flex flex-wrap gap-1.5">
                        <span className={`badge ${meta.chip}`}>{meta.label}</span>
                        {x?.startsAt ? (
                          <span className="badge bg-slate-900 text-white">
                            🗓 {x.recurrence ? `Every ${x.recurrence.weekdays.map((d) => DAY_NAMES[d]).join(" & ")} · next ` : ""}
                            {formatWhen(x.startsAt, x.allDay)}
                          </span>
                        ) : null}
                        {x?.location ? <span className="badge bg-slate-100 text-slate-700">📍 {x.location}</span> : null}
                        {x?.courseCode ? <span className="badge bg-indigo-50 text-indigo-700">{x.courseCode}</span> : null}
                        {/cancel/i.test(email.subject + email.body) ? <span className="badge bg-rose-100 text-rose-700">Cancelled</span> : null}
                      </span>
                      <span className="mt-2 block text-sm leading-relaxed text-slate-600">{email.summary}</span>
                    </span>
                    <span className="text-xs text-slate-400">{open ? "▲" : "▼"}</span>
                  </button>

                  {open ? (
                    <div className="space-y-3 border-t border-slate-100 bg-slate-50/50 p-4">
                      {email.actionItems.length ? (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">What you need to do</p>
                          <ul className="mt-1.5 space-y-1.5">
                            {email.actionItems.map((item) => (
                              <li key={item} className="flex gap-2 text-sm text-slate-700">
                                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                                {item}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Original message</p>
                        <p className="mt-1.5 whitespace-pre-wrap rounded-xl bg-white p-3 text-[13px] leading-relaxed text-slate-700 ring-1 ring-slate-100">
                          {email.body}
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-end gap-2">
                        <button onClick={() => archiveEmail(email)} className="btn-secondary btn-sm">
                          Archive
                        </button>
                        <ConfirmButton onConfirm={() => deleteEmail(email)} prompt="Confirm?" />
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })
          )}
        </section>

        {/* ------------------------- Reminder notebook ------------------------ */}
        <section className="card h-fit p-5 xl:sticky xl:top-24">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="section-title">Reminder notebook</h3>
              <p className="muted">Lectures, exams and events found in your mail — plus your own.</p>
            </div>
            <button onClick={openReminderModal} className="btn-primary btn-sm">
              + Add
            </button>
          </div>

          <label className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            <input type="checkbox" className="accent-indigo-600" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
            Show completed & past
          </label>

          <div className="mt-4 max-h-[70vh] space-y-5 overflow-y-auto pr-1">
            {groupedReminders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center">
                <p className="text-2xl">🗒️</p>
                <p className="mt-2 text-sm font-semibold text-slate-800">Nothing scheduled</p>
                <p className="mt-1 text-xs text-slate-500">Sync your inbox or add a reminder for your next lecture.</p>
              </div>
            ) : (
              groupedReminders.map(([heading, items]) => (
                <div key={heading}>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">{heading}</p>
                  <div className="space-y-2">
                    {items.map((reminder) => {
                      const meta = CATEGORY_META[reminder.kind] ?? CATEGORY_META.custom;
                      const time = new Date(reminder.startsAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
                      return (
                        <div
                          key={reminder.id}
                          className={`group flex items-start gap-3 rounded-xl border p-3 transition ${
                            reminder.done ? "border-slate-100 bg-slate-50 opacity-60" : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={reminder.done}
                            onChange={() => toggleReminder(reminder)}
                            className="mt-1 h-4 w-4 shrink-0 accent-emerald-600"
                            aria-label={`Mark ${reminder.title} done`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-900">{time}</span>
                              <span className={`badge py-0.5 ${meta.chip}`}>
                                {meta.icon} {meta.label}
                              </span>
                            </div>
                            <p className={`mt-1 text-sm font-medium ${reminder.done ? "text-slate-500 line-through" : "text-slate-800"}`}>
                              {reminder.title}
                            </p>
                            {reminder.location ? <p className="mt-0.5 text-xs text-slate-500">📍 {reminder.location}</p> : null}
                            {reminder.details ? <p className="mt-1 line-clamp-2 text-xs text-slate-500">{reminder.details}</p> : null}
                          </div>
                          <button
                            onClick={() => deleteReminder(reminder)}
                            className="text-xs text-slate-300 opacity-0 transition hover:text-rose-500 group-hover:opacity-100"
                            aria-label="Delete reminder"
                          >
                            ✕
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <Modal
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        title="Analyse an email"
        description="Paste any message from your university inbox. Dates, rooms, courses and action items are extracted and added to your reminder notebook."
        wide
      >
        <form onSubmit={submitPaste} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="pFrom">
                From (optional)
              </label>
              <input id="pFrom" className="input" value={pasteForm.fromAddress} onChange={(e) => setPasteForm((f) => ({ ...f, fromAddress: e.target.value }))} placeholder="tutor@university.edu" />
            </div>
            <div>
              <label className="label" htmlFor="pSubject">
                Subject
              </label>
              <input id="pSubject" className="input" required value={pasteForm.subject} onChange={(e) => setPasteForm((f) => ({ ...f, subject: e.target.value }))} placeholder="MATH 152 revision session on Friday" />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="label" htmlFor="pBody">
                Message
              </label>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() =>
                  setPasteForm({
                    fromAddress: "h.cho@northgate.edu",
                    subject: "MATH 152 revision session — Friday 2pm",
                    body: "Hi everyone,\n\nI'm running an extra revision session for Midterm 2 on Friday at 2:00pm in Room 118 (Maths Building). Please bring your integration worksheet and any questions on partial fractions. Make sure you've attempted questions 1–10 beforehand.\n\nDr. Cho",
                  })
                }
              >
                Load example
              </button>
            </div>
            <textarea
              id="pBody"
              required
              className="input min-h-[200px] resize-y text-[13px] leading-relaxed"
              value={pasteForm.body}
              onChange={(e) => setPasteForm((f) => ({ ...f, body: e.target.value }))}
              placeholder="Paste the full email text here…"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" className="btn-secondary" onClick={() => setPasteOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? <Spinner /> : null} Analyse email
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={reminderOpen} onClose={() => setReminderOpen(false)} title="Add a reminder" description="You'll get a notification 24 hours before and again when it's about to start.">
        <form onSubmit={submitReminder} className="space-y-4">
          <div>
            <label className="label" htmlFor="rTitle">
              What
            </label>
            <input id="rTitle" className="input" required value={reminderForm.title} onChange={(e) => setReminderForm((f) => ({ ...f, title: e.target.value }))} placeholder="CS 301 lecture — query optimisation" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="rWhen">
                When
              </label>
              <input id="rWhen" type="datetime-local" required className="input" value={reminderForm.startsAt} onChange={(e) => setReminderForm((f) => ({ ...f, startsAt: e.target.value }))} />
            </div>
            <div>
              <label className="label" htmlFor="rKind">
                Type
              </label>
              <select id="rKind" className="input" value={reminderForm.kind} onChange={(e) => setReminderForm((f) => ({ ...f, kind: e.target.value }))}>
                {["custom", "lecture", "exam", "deadline", "event", "booking"].map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_META[k].icon} {CATEGORY_META[k].label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="rWhere">
              Where (optional)
            </label>
            <input id="rWhere" className="input" value={reminderForm.location} onChange={(e) => setReminderForm((f) => ({ ...f, location: e.target.value }))} placeholder="Lecture Hall B" />
          </div>
          <div>
            <label className="label" htmlFor="rNotes">
              Notes (optional)
            </label>
            <textarea id="rNotes" className="input min-h-[80px]" value={reminderForm.details} onChange={(e) => setReminderForm((f) => ({ ...f, details: e.target.value }))} placeholder="Bring laptop, read chapter 11 first" />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" className="btn-secondary" onClick={() => setReminderOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={busy}>
              Add reminder
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
