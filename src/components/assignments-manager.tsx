"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client";
import {
  colorOf,
  dueLabel,
  PRIORITY_META,
  STATUS_META,
  toDatetimeLocal,
  TYPE_ICONS,
} from "@/lib/format";
import { isOverdue } from "@/lib/overdue";
import type { AssignmentRow, CourseRow } from "@/lib/types";
import { ConfirmButton, EmptyState, Modal, ProgressBar, useToast } from "@/components/ui";

const STATUSES = ["todo", "in_progress", "submitted", "graded"] as const;
const FILTERS = ["all", ...STATUSES, "overdue"] as const;
const TYPES = ["homework", "problem-set", "essay", "project", "lab", "reading", "quiz", "report"] as const;
const PRIORITIES = ["low", "medium", "high"] as const;

const NEXT_STATUS: Record<string, string> = {
  todo: "in_progress",
  in_progress: "submitted",
  submitted: "graded",
  graded: "graded",
};

type FormState = {
  title: string;
  courseId: string;
  type: string;
  status: string;
  priority: string;
  dueAt: string;
  estimatedHours: string;
  progress: number;
  grade: string;
  description: string;
};

const EMPTY_FORM: FormState = {
  title: "",
  courseId: "",
  type: "homework",
  status: "todo",
  priority: "medium",
  dueAt: "",
  estimatedHours: "2",
  progress: 0,
  grade: "",
  description: "",
};

export function AssignmentsManager({
  initialAssignments,
  courses,
  initialCourseFilter = "all",
}: {
  initialAssignments: AssignmentRow[];
  courses: CourseRow[];
  initialCourseFilter?: string;
}) {
  const toast = useToast();
  const [items, setItems] = useState(initialAssignments);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [courseFilter, setCourseFilter] = useState<string>(initialCourseFilter);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AssignmentRow | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  // Snapshot of the form as it was opened, so closing can ask before discarding typed changes.
  const [formBaseline, setFormBaseline] = useState(() => JSON.stringify(EMPTY_FORM));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const formDirty = JSON.stringify(form) !== formBaseline;
  const closeModal = useCallback(() => {
    if (formDirty && !window.confirm("Discard your unsaved changes?")) return;
    setModalOpen(false);
  }, [formDirty]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: items.length };
    for (const status of STATUSES) map[status] = items.filter((a) => a.status === status).length;
    map.overdue = items.filter((a) => isOverdue(a.dueAt, a.status)).length;
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    return items
      .filter((a) =>
        statusFilter === "all"
          ? true
          : statusFilter === "overdue"
            ? isOverdue(a.dueAt, a.status)
            : a.status === statusFilter,
      )
      .filter((a) => (courseFilter === "all" ? true : a.courseId === courseFilter))
      .filter((a) =>
        query.trim()
          ? `${a.title} ${a.description} ${a.course?.code ?? ""} ${a.course?.name ?? ""}`
              .toLowerCase()
              .includes(query.trim().toLowerCase())
          : true,
      )
      .sort((a, b) => {
        const statusRank = STATUSES.indexOf(a.status as (typeof STATUSES)[number]) - STATUSES.indexOf(b.status as (typeof STATUSES)[number]);
        if (statusRank !== 0) return statusRank;
        const aTime = a.dueAt ? new Date(a.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
        const bTime = b.dueAt ? new Date(b.dueAt).getTime() : Number.MAX_SAFE_INTEGER;
        return aTime - bTime;
      });
  }, [items, statusFilter, courseFilter, query]);

  const openForm = (next: FormState) => {
    setForm(next);
    setFormBaseline(JSON.stringify(next));
    setError(null);
    setModalOpen(true);
  };

  const openCreate = () => {
    setEditing(null);
    openForm(EMPTY_FORM);
  };

  const openEdit = (assignment: AssignmentRow) => {
    setEditing(assignment);
    openForm({
      title: assignment.title,
      courseId: assignment.courseId ?? "",
      type: assignment.type,
      status: assignment.status,
      priority: assignment.priority,
      dueAt: toDatetimeLocal(assignment.dueAt),
      estimatedHours: String(assignment.estimatedHours),
      progress: assignment.progress,
      grade: assignment.grade === null ? "" : String(assignment.grade),
      description: assignment.description,
    });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      title: form.title,
      courseId: form.courseId || null,
      type: form.type,
      status: form.status,
      priority: form.priority,
      dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : null,
      estimatedHours: Number(form.estimatedHours) || 1,
      progress: form.status === "submitted" || form.status === "graded" ? 100 : form.progress,
      grade: form.grade === "" ? null : Number(form.grade),
      description: form.description,
    };

    const tempId = `temp-${Date.now()}`;
    const optimistic: AssignmentRow = {
      id: editing?.id ?? tempId,
      userId: "",
      courseId: payload.courseId,
      title: payload.title,
      description: payload.description,
      type: payload.type,
      status: payload.status,
      priority: payload.priority,
      progress: payload.progress,
      estimatedHours: payload.estimatedHours,
      dueAt: payload.dueAt ? new Date(payload.dueAt) : null,
      grade: payload.grade,
      completedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      course: courses.find((c) => c.id === payload.courseId)
        ? {
            name: courses.find((c) => c.id === payload.courseId)!.name,
            code: courses.find((c) => c.id === payload.courseId)!.code,
            color: courses.find((c) => c.id === payload.courseId)!.color,
          }
        : null,
    };

    const previous = items;
    if (editing) setItems((list) => list.map((row) => (row.id === editing.id ? optimistic : row)));
    else setItems((list) => [optimistic, ...list]);

    // The form stays open until the server accepts the change, so a rejected save keeps what was typed.
    try {
      if (editing) {
        const data = await api<{ assignment: AssignmentRow }>(`/api/assignments/${editing.id}`, {
          method: "PATCH",
          json: payload,
        });
        setItems((list) => list.map((row) => (row.id === editing.id ? { ...data.assignment, course: optimistic.course } : row)));
        toast.push("Assignment updated");
      } else {
        const data = await api<{ assignment: AssignmentRow }>("/api/assignments", { method: "POST", json: payload });
        setItems((list) => list.map((row) => (row.id === tempId ? { ...data.assignment, course: optimistic.course } : row)));
        toast.push("Assignment added to your tracker");
      }
      setModalOpen(false);
    } catch (err) {
      setItems(previous);
      setError(err instanceof Error ? err.message : "Save failed. Your changes are still here, so try again.");
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (assignment: AssignmentRow, status: string) => {
    const previous = items;
    setItems((list) =>
      list.map((row) =>
        row.id === assignment.id
          ? { ...row, status, progress: status === "submitted" || status === "graded" ? 100 : row.progress }
          : row,
      ),
    );
    setBusyId(assignment.id);
    try {
      const data = await api<{ assignment: AssignmentRow }>(`/api/assignments/${assignment.id}`, {
        method: "PATCH",
        json: { status },
      });
      setItems((list) => list.map((row) => (row.id === assignment.id ? { ...row, ...data.assignment } : row)));
      toast.push(`${assignment.title} → ${STATUS_META[status]?.label ?? status}`);
    } catch (err) {
      setItems(previous);
      toast.push(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setBusyId(null);
    }
  };

  // Slider drags update the UI instantly; the save is debounced so one drag = one request.
  const progressTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const progressBaseline = useRef(new Map<string, AssignmentRow>());

  const setProgress = (assignment: AssignmentRow, progress: number) => {
    if (!progressBaseline.current.has(assignment.id)) progressBaseline.current.set(assignment.id, assignment);
    setItems((list) => list.map((row) => (row.id === assignment.id ? { ...row, progress } : row)));

    const existing = progressTimers.current.get(assignment.id);
    if (existing) clearTimeout(existing);
    progressTimers.current.set(
      assignment.id,
      setTimeout(async () => {
        progressTimers.current.delete(assignment.id);
        const baseline = progressBaseline.current.get(assignment.id) ?? assignment;
        progressBaseline.current.delete(assignment.id);
        setBusyId(assignment.id);
        try {
          const data = await api<{ assignment: AssignmentRow }>(`/api/assignments/${assignment.id}`, {
            method: "PATCH",
            json: { progress, status: progress > 0 && baseline.status === "todo" ? "in_progress" : undefined },
          });
          // Show what the server stored (it can change progress or status), unless a newer drag is pending.
          if (!progressTimers.current.has(assignment.id)) {
            setItems((list) => list.map((row) => (row.id === assignment.id ? { ...row, ...data.assignment } : row)));
          }
        } catch (err) {
          setItems((list) => list.map((row) => (row.id === assignment.id ? { ...row, progress: baseline.progress } : row)));
          toast.push(err instanceof Error ? err.message : "Update failed", "error");
        } finally {
          setBusyId(null);
        }
      }, 450),
    );
  };

  const remove = async (assignment: AssignmentRow) => {
    const previous = items;
    setItems((list) => list.filter((row) => row.id !== assignment.id));
    try {
      await api(`/api/assignments/${assignment.id}`, { method: "DELETE" });
      toast.push("Assignment deleted", "info");
    } catch (err) {
      setItems(previous);
      toast.push(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  return (
    <div className="space-y-5">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-slate-100 p-1">
            {FILTERS.map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === status ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {status === "all" ? "All" : status === "overdue" ? "Overdue" : STATUS_META[status].label}
                <span className="ml-1.5 text-[10px] text-slate-400">{counts[status] ?? 0}</span>
              </button>
            ))}
          </div>
          <select className="input w-auto py-2 text-xs" value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}>
            <option value="all">All courses</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.code} · {course.name}
              </option>
            ))}
          </select>
          <input
            className="input w-auto min-w-[180px] flex-1 py-2 text-xs"
            placeholder="Search assignments…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button onClick={openCreate} className="btn-primary">
          + New assignment
        </button>
      </div>

      {filtered.length === 0 ? (
        items.length === 0 ? (
          <EmptyState
            icon="▤"
            title="No assignments yet"
            description="Add your first deadline and StudyForge will track progress, send milestone nudges and surface it on your dashboard."
            action={
              <button onClick={openCreate} className="btn-primary">
                Create your first assignment
              </button>
            }
          />
        ) : (
          <EmptyState
            icon="🔍"
            title="Nothing matches those filters"
            description="Try clearing the search box or switching back to the All tab."
            action={
              <button
                className="btn-secondary"
                onClick={() => {
                  setStatusFilter("all");
                  setCourseFilter("all");
                  setQuery("");
                }}
              >
                Reset filters
              </button>
            }
          />
        )
      ) : (
        <div className="grid gap-3">
          {filtered.map((assignment) => {
            const meta = STATUS_META[assignment.status] ?? STATUS_META.todo;
            const priority = PRIORITY_META[assignment.priority] ?? PRIORITY_META.medium;
            const due = dueLabel(assignment.dueAt);
            const palette = colorOf(assignment.course?.color);
            const tone = due.tone === "overdue" ? "rose" : due.tone === "today" || due.tone === "soon" ? "amber" : "indigo";
            return (
              <article
                key={assignment.id}
                className="card animate-fade-up p-4 transition hover:border-slate-300"
              >
                <div className="flex flex-wrap items-start gap-3 sm:flex-nowrap">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-lg ring-1 ring-slate-100">
                    {TYPE_ICONS[assignment.type] ?? "📝"}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={`text-sm font-semibold ${assignment.status === "graded" || assignment.status === "submitted" ? "text-slate-500" : "text-slate-900"}`}>
                        {assignment.title}
                      </h3>
                      <span className={`badge ${meta.badge}`}>{meta.label}</span>
                      <span className={`badge ${priority.badge}`}>{priority.label}</span>
                      {assignment.grade !== null ? <span className="badge bg-emerald-50 text-emerald-700">Grade {assignment.grade}%</span> : null}
                    </div>

                    {assignment.description ? (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500">{assignment.description}</p>
                    ) : null}

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
                      {assignment.course ? (
                        <span className={`badge ${palette.chip}`}>
                          {assignment.course.code} · {assignment.course.name}
                        </span>
                      ) : (
                        <span className="badge bg-slate-100 text-slate-500">No course</span>
                      )}
                      <span className={due.tone === "overdue" ? "font-semibold text-rose-600" : due.tone === "today" ? "font-semibold text-amber-600" : ""}>
                        ⏱ {due.text}
                      </span>
                      <span>· {assignment.estimatedHours}h est.</span>
                    </div>

                    <div className="mt-3 flex items-center gap-3">
                      <ProgressBar value={assignment.progress} tone={tone} />
                      <span className="w-9 text-right text-xs font-semibold text-slate-600">{assignment.progress}%</span>
                    </div>

                    {assignment.status === "todo" || assignment.status === "in_progress" ? (
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={assignment.progress}
                        onChange={(e) => setProgress(assignment, Number(e.target.value))}
                        className="mt-2 h-1.5 w-full cursor-pointer accent-indigo-600"
                        aria-label={`Progress for ${assignment.title}`}
                      />
                    ) : null}
                  </div>

                  <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto sm:flex-col sm:items-stretch">
                    {assignment.status !== "graded" ? (
                      <button
                        onClick={() => setStatus(assignment, NEXT_STATUS[assignment.status])}
                        disabled={busyId === assignment.id}
                        className="btn-primary btn-sm flex-1"
                      >
                        {assignment.status === "todo" ? "Start" : assignment.status === "in_progress" ? "Submit" : "Grade"}
                      </button>
                    ) : null}
                    <button onClick={() => openEdit(assignment)} className="btn-secondary btn-sm flex-1">
                      Edit
                    </button>
                    <ConfirmButton onConfirm={() => remove(assignment)} label="Delete" prompt="Confirm?" className="btn-danger btn-sm flex-1" windowMs={6000} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit assignment" : "New assignment"}
        description={editing ? "Update details, progress or the grade." : "Everything you add here feeds your dashboard and notifications."}
        wide
      >
        <form id="assignment-form" onSubmit={submit} className="space-y-4">
          <div>
            <label className="label" htmlFor="title">
              Title
            </label>
            <input
              id="title"
              className="input"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Normalisation problem set 3"
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="course">
                Course
              </label>
              <select id="course" className="input" value={form.courseId} onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value }))}>
                <option value="">No course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code} · {course.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="type">
                Type
              </label>
              <select id="type" className="input" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
                {TYPES.map((type) => (
                  <option key={type} value={type}>
                    {TYPE_ICONS[type]} {type.replace("-", " ")}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="status">
                Status
              </label>
              <select id="status" className="input" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_META[status].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="priority">
                Priority
              </label>
              <select id="priority" className="input" value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}>
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_META[priority].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="dueAt">
                Due
              </label>
              <input
                id="dueAt"
                type="datetime-local"
                className="input"
                value={form.dueAt}
                onChange={(e) => setForm((f) => ({ ...f, dueAt: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="hours">
                Estimated hours
              </label>
              <input
                id="hours"
                type="number"
                min="0.5"
                step="0.5"
                className="input"
                value={form.estimatedHours}
                onChange={(e) => setForm((f) => ({ ...f, estimatedHours: e.target.value }))}
              />
            </div>
            <div>
              <label className="label" htmlFor="progressField">
                Progress · {form.progress}%
              </label>
              <input
                id="progressField"
                type="range"
                min="0"
                max="100"
                step="5"
                className="mt-3 w-full accent-indigo-600"
                value={form.progress}
                onChange={(e) => setForm((f) => ({ ...f, progress: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="label" htmlFor="gradeField">
                Grade %
              </label>
              <input
                id="gradeField"
                type="number"
                min="0"
                max="100"
                className="input"
                value={form.grade}
                onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value }))}
                placeholder="—"
              />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="description">
              Notes / brief
            </label>
            <textarea
              id="description"
              className="input min-h-[96px] resize-y"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="What exactly does the brief ask for?"
            />
          </div>

          {error ? (
            <p role="alert" className="text-sm font-medium text-rose-600">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" onClick={closeModal} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {editing ? "Save changes" : "Add assignment"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
