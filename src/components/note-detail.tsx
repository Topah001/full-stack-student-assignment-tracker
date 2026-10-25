"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { colorOf } from "@/lib/format";
import type { CourseRow, NoteRow, QuizRow } from "@/lib/types";
import { Modal, ProgressBar, Spinner, useToast } from "@/components/ui";

type Tab = "summary" | "keypoints" | "concepts" | "lessons" | "source";

export function NoteDetail({
  note: initialNote,
  quizzes,
  courses,
}: {
  note: NoteRow;
  quizzes: Pick<QuizRow, "id" | "title" | "difficulty" | "questions">[];
  courses: CourseRow[];
}) {
  const toast = useToast();
  const router = useRouter();
  const [note, setNote] = useState(initialNote);
  const [tab, setTab] = useState<Tab>("summary");
  const [busy, setBusy] = useState<"summarise" | "test" | null>(null);
  const [testOpen, setTestOpen] = useState(false);
  const [difficulty, setDifficulty] = useState("mixed");
  const [count, setCount] = useState(6);
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({ title: note.title, courseId: note.courseId ?? "", content: note.content });

  const palette = colorOf(note.course?.color);

  const reanalyse = async () => {
    setBusy("summarise");
    try {
      const data = await api<{ note: NoteRow }>(`/api/notes/${note.id}`, { method: "POST" });
      setNote({ ...data.note, course: note.course });
      toast.push("Re-analysed — deeper summary and a fresh test were generated");
      router.refresh();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Analysis failed", "error");
    } finally {
      setBusy(null);
    }
  };

  const generateTest = async () => {
    setBusy("test");
    try {
      const data = await api<{ quiz: { id: string } }>("/api/quizzes", {
        method: "POST",
        json: { noteId: note.id, difficulty, count },
      });
      setTestOpen(false);
      toast.push("Test generated — good luck!");
      router.push(`/dashboard/tests/${data.quiz.id}`);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Generation failed", "error");
    } finally {
      setBusy(null);
    }
  };

  const saveEdits = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy("summarise");
    try {
      const data = await api<{ note: NoteRow }>(`/api/notes/${note.id}`, {
        method: "PATCH",
        json: { title: form.title, courseId: form.courseId || null, content: form.content },
      });
      const course = courses.find((c) => c.id === form.courseId);
      setNote({ ...data.note, course: course ? { name: course.name, code: course.code, color: course.color } : null });
      setEditOpen(false);
      toast.push("Note saved and re-summarised");
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setBusy(null);
    }
  };

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "summary", label: "Summary" },
    { id: "keypoints", label: "Key points", count: note.keyPoints.length },
    { id: "concepts", label: "Concepts", count: note.keywords.length },
    { id: "lessons", label: "Lessons", count: note.resources.length },
    { id: "source", label: "Full text" },
  ];

  const maxCount = Math.max(1, ...note.keywords.map((k) => k.count));

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link href="/dashboard/notes" className="hover:text-slate-800">
          ← All notes
        </Link>
      </div>

      <header className="card animate-fade-up p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {note.course ? (
                <span className={`badge ${palette.chip}`}>
                  {note.course.code} · {note.course.name}
                </span>
              ) : (
                <span className="badge bg-slate-100 text-slate-500">General</span>
              )}
              <span className="badge bg-slate-100 text-slate-600">{note.wordCount} words</span>
              <span className="badge bg-slate-100 text-slate-600">{note.readingMinutes} min read</span>
            </div>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-900">{note.title}</h2>
            <p className="mt-1 text-xs text-slate-500">
              Analysed {new Date(note.updatedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setEditOpen(true)} className="btn-secondary">
              Edit
            </button>
            <button onClick={reanalyse} className="btn-secondary" disabled={busy === "summarise"}>
              {busy === "summarise" ? <Spinner /> : "⟳"} Re-analyse
            </button>
            <button onClick={() => setTestOpen(true)} className="btn-primary">
              ◉ Generate test
            </button>
          </div>
        </div>
      </header>

      <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === item.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {item.label}
            {item.count !== undefined ? <span className="ml-1.5 text-[10px] text-slate-400">{item.count}</span> : null}
          </button>
        ))}
      </div>

      <section className="card animate-fade-up p-6">
        {tab === "summary" ? (
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Auto summary</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-700">{note.summary}</p>
            </div>
            <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Concept density</p>
                <div className="mt-2">
                  <ProgressBar value={Math.min(100, note.keywords.length * 8)} />
                </div>
                <p className="mt-1.5 text-xs text-slate-500">{note.keywords.length} distinct concepts tracked</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Detected topics</p>
                <p className="mt-1.5 text-xs text-slate-600">{note.topics.join(", ") || "—"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ready-made tests</p>
                <div className="mt-1.5 space-y-1.5">
                  {quizzes.length === 0 ? (
                    <p className="text-xs text-slate-500">None yet — generate one.</p>
                  ) : (
                    quizzes.slice(0, 3).map((quiz) => (
                      <Link
                        key={quiz.id}
                        href={`/dashboard/tests/${quiz.id}`}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      >
                        <span className="truncate">{quiz.difficulty} · {quiz.questions.length} Qs</span>
                        <span>→</span>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {tab === "keypoints" ? (
          <ol className="space-y-3">
            {note.keyPoints.map((point, index) => (
              <li key={index} className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 text-[11px] font-bold text-white">
                  {index + 1}
                </span>
                <p className="text-sm leading-relaxed text-slate-700">{point}</p>
              </li>
            ))}
            {note.keyPoints.length === 0 ? <p className="text-sm text-slate-500">No key points extracted yet.</p> : null}
          </ol>
        ) : null}

        {tab === "concepts" ? (
          <div className="space-y-3">
            {note.keywords.map((keyword) => (
              <div key={keyword.term} className="flex items-center gap-3">
                <span className="w-40 shrink-0 truncate text-sm font-medium text-slate-700">{keyword.term}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                    style={{ width: `${(keyword.count / maxCount) * 100}%` }}
                  />
                </div>
                <span className="w-10 text-right text-xs text-slate-500">{keyword.count}</span>
              </div>
            ))}
            {note.keywords.length === 0 ? <p className="text-sm text-slate-500">No concepts detected.</p> : null}
          </div>
        ) : null}

        {tab === "lessons" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {note.resources.map((resource) => (
              <a
                key={resource.url}
                href={resource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex gap-3 rounded-xl border border-slate-200 p-3.5 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span className="flex h-14 w-24 shrink-0 flex-col items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 to-red-600 text-white">
                  <span className="text-lg leading-none">▶</span>
                  <span className="mt-0.5 text-[9px] uppercase tracking-wide opacity-80">YouTube</span>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">{resource.title}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{resource.channel}</span>
                  <span className="mt-1 inline-block badge bg-slate-100 text-slate-600">{resource.topic}</span>
                </span>
              </a>
            ))}
            {note.resources.length === 0 ? <p className="text-sm text-slate-500">No lessons matched this note yet — try re-analysing.</p> : null}
          </div>
        ) : null}

        {tab === "source" ? (
          <div className="space-y-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 font-mono text-[13px] leading-relaxed text-slate-700">
            {note.content}
          </div>
        ) : null}
      </section>

      <Modal open={testOpen} onClose={() => setTestOpen(false)} title="Generate a practice test" description="Questions are synthesised from this note set only.">
        <div className="space-y-4">
          <div>
            <span className="label">Difficulty</span>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { id: "quick", label: "Quick recall", hint: "Mostly true/false & cloze" },
                { id: "mixed", label: "Mixed", hint: "Balanced question types" },
                { id: "deep", label: "Deep", hint: "Definitions & short answers" },
              ].map((option) => (
                <button
                  key={option.id}
                  onClick={() => setDifficulty(option.id)}
                  className={`rounded-xl border p-3 text-left transition ${
                    difficulty === option.id ? "border-indigo-400 bg-indigo-50" : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <span className="block text-sm font-semibold text-slate-900">{option.label}</span>
                  <span className="block text-[11px] text-slate-500">{option.hint}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="count">
              Questions · {count}
            </label>
            <input id="count" type="range" min="3" max="12" value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full accent-indigo-600" />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button className="btn-secondary" onClick={() => setTestOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={generateTest} disabled={busy === "test"}>
              {busy === "test" ? <Spinner /> : null} Build test
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit note" description="Changing the text re-runs the analysis automatically." wide>
        <form onSubmit={saveEdits} className="space-y-4">
          <div>
            <label className="label" htmlFor="editTitle">
              Title
            </label>
            <input id="editTitle" className="input" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required />
          </div>
          <div>
            <label className="label" htmlFor="editCourse">
              Course
            </label>
            <select id="editCourse" className="input" value={form.courseId} onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value }))}>
              <option value="">No course</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} · {course.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="editContent">
              Content
            </label>
            <textarea
              id="editContent"
              className="input min-h-[240px] resize-y font-mono text-[13px]"
              value={form.content}
              onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              required
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" className="btn-secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={busy === "summarise"}>
              {busy === "summarise" ? <Spinner /> : null} Save & re-summarise
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
