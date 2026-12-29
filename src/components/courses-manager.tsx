"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client";
import { colorOf } from "@/lib/format";
import type { CourseRow } from "@/lib/types";
import { ConfirmButton, EmptyState, Modal, ProgressBar, useToast } from "@/components/ui";

const COLORS = ["indigo", "violet", "sky", "emerald", "amber", "rose"] as const;

type FormState = { name: string; code: string; instructor: string; color: string; credits: string };
const EMPTY: FormState = { name: "", code: "", instructor: "", color: "indigo", credits: "3" };

export function CoursesManager({ initialCourses }: { initialCourses: CourseRow[] }) {
  const toast = useToast();
  const [items, setItems] = useState(initialCourses);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CourseRow | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setError(null);
    setOpen(true);
  };

  const openEdit = (course: CourseRow) => {
    setEditing(course);
    setForm({
      name: course.name,
      code: course.code,
      instructor: course.instructor,
      color: course.color,
      credits: String(course.credits),
    });
    setError(null);
    setOpen(true);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      name: form.name,
      code: form.code,
      instructor: form.instructor,
      color: form.color,
      credits: Number(form.credits) || 3,
    };
    const previous = items;
    const tempId = `temp-${Date.now()}`;
    const optimistic: CourseRow = {
      id: editing?.id ?? tempId,
      userId: "",
      createdAt: new Date(),
      assignmentCount: editing?.assignmentCount ?? 0,
      openCount: editing?.openCount ?? 0,
      ...payload,
    };

    if (editing) setItems((list) => list.map((c) => (c.id === editing.id ? optimistic : c)));
    else setItems((list) => [...list, optimistic]);
    setOpen(false);

    try {
      if (editing) {
        const data = await api<{ course: CourseRow }>(`/api/courses/${editing.id}`, { method: "PATCH", json: payload });
        setItems((list) => list.map((c) => (c.id === editing.id ? { ...data.course, assignmentCount: editing.assignmentCount, openCount: editing.openCount } : c)));
        toast.push("Course updated");
      } else {
        const data = await api<{ course: CourseRow }>("/api/courses", { method: "POST", json: payload });
        setItems((list) => list.map((c) => (c.id === tempId ? { ...data.course, assignmentCount: 0, openCount: 0 } : c)));
        toast.push(`${payload.code} added to your timetable`);
      }
    } catch (err) {
      setItems(previous);
      toast.push(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (course: CourseRow) => {
    const previous = items;
    setItems((list) => list.filter((c) => c.id !== course.id));
    try {
      await api(`/api/courses/${course.id}`, { method: "DELETE" });
      toast.push(`${course.code} removed — its assignments are now uncategorised`, "info");
    } catch (err) {
      setItems(previous);
      toast.push(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const totalOpen = items.reduce((sum, c) => sum + c.openCount, 0);
  const totalCredits = items.reduce((sum, c) => sum + c.credits, 0);

  return (
    <div className="space-y-5">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Modules</p>
            <p className="text-2xl font-black tracking-tight text-slate-900">{items.length}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Open tasks</p>
            <p className="text-2xl font-black tracking-tight text-slate-900">{totalOpen}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Credits</p>
            <p className="text-2xl font-black tracking-tight text-slate-900">{totalCredits}</p>
          </div>
        </div>
        <button onClick={openCreate} className="btn-primary">
          + Add course
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon="◆"
          title="No courses yet"
          description="Create your modules first — assignments, notes and tests all attach to a course for colour-coded workload tracking."
          action={
            <button onClick={openCreate} className="btn-primary">
              Create your first course
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((course) => {
            const palette = colorOf(course.color);
            const completion = course.assignmentCount
              ? Math.round(((course.assignmentCount - course.openCount) / course.assignmentCount) * 100)
              : 0;
            return (
              <article key={course.id} className="card animate-fade-up group relative overflow-hidden p-5">
                <div className={`absolute inset-x-0 top-0 h-1 ${palette.solid}`} />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className={`badge ${palette.chip}`}>{course.code}</span>
                    <h3 className="mt-2 truncate text-base font-bold tracking-tight text-slate-900">{course.name}</h3>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {course.instructor || "No instructor set"} · {course.credits} credits
                    </p>
                  </div>
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${palette.solid} text-sm font-bold text-white`}>
                    {course.code.slice(0, 2).toUpperCase()}
                  </span>
                </div>

                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {course.openCount} open · {course.assignmentCount} total
                    </span>
                    <span className="font-semibold text-slate-700">{completion}%</span>
                  </div>
                  <ProgressBar value={completion} />
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                  <Link href={`/dashboard/assignments?courseId=${course.id}`} className="btn-secondary btn-sm flex-1">
                    View work
                  </Link>
                  <button onClick={() => openEdit(course)} className="btn-ghost btn-sm">
                    Edit
                  </button>
                  <ConfirmButton
                    onConfirm={() => remove(course)}
                    className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50"
                    prompt="Unlinks its work?"
                    windowMs={6000}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit course" : "Add a course"}
        description="Courses give every assignment, note and test a colour and a code."
      >
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="code">
                Course code
              </label>
              <input id="code" className="input" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} placeholder="CS 301" required />
            </div>
            <div>
              <label className="label" htmlFor="name">
                Course name
              </label>
              <input id="name" className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Database Systems" required />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="instructor">
                Instructor
              </label>
              <input id="instructor" className="input" value={form.instructor} onChange={(e) => setForm((f) => ({ ...f, instructor: e.target.value }))} placeholder="Dr. Priya Raman" />
            </div>
            <div>
              <label className="label" htmlFor="credits">
                Credits
              </label>
              <input id="credits" type="number" min="1" max="12" className="input" value={form.credits} onChange={(e) => setForm((f) => ({ ...f, credits: e.target.value }))} />
            </div>
          </div>
          <div>
            <span className="label">Colour</span>
            <div className="flex gap-2">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, color }))}
                  className={`h-9 w-9 rounded-xl ${colorOf(color).solid} transition ${
                    form.color === color ? "ring-2 ring-slate-900 ring-offset-2" : "opacity-70 hover:opacity-100"
                  }`}
                  aria-label={color}
                />
              ))}
            </div>
          </div>
          {error ? <p className="text-sm font-medium text-rose-600">{error}</p> : null}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {editing ? "Save changes" : "Add course"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
