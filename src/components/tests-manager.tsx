"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api } from "@/lib/client";
import { colorOf, relativeTime } from "@/lib/format";
import type { AttemptRow, CourseRow, NoteRow, QuizRow } from "@/lib/types";
import { ConfirmButton, EmptyState, ProgressBar, Spinner, useToast } from "@/components/ui";

export function TestsManager({
  initialQuizzes,
  notes,
  attempts,
}: {
  initialQuizzes: QuizRow[];
  notes: Pick<NoteRow, "id" | "title" | "wordCount" | "course">[];
  attempts: AttemptRow[];
}) {
  const toast = useToast();
  const router = useRouter();
  const [items, setItems] = useState(initialQuizzes);
  const [noteId, setNoteId] = useState(notes[0]?.id ?? "");
  const [difficulty, setDifficulty] = useState("mixed");
  const [count, setCount] = useState(6);
  const [building, setBuilding] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const bestOverall = useMemo(
    () => (items.length ? Math.round(items.reduce((sum, q) => sum + q.bestScore, 0) / items.length) : 0),
    [items],
  );
  const totalAttempts = attempts.length;

  const build = async () => {
    if (!noteId) {
      toast.push("Upload some notes first — tests are generated from them.", "info");
      return;
    }
    setBuilding(true);
    try {
      const data = await api<{ quiz: QuizRow }>("/api/quizzes", {
        method: "POST",
        json: { noteId, difficulty, count },
      });
      const note = notes.find((n) => n.id === noteId);
      setItems((list) => [
        { ...data.quiz, course: note?.course ?? null, noteTitle: note?.title ?? null, attemptCount: 0, bestScore: 0 },
        ...list,
      ]);
      toast.push("Test ready — opening it now");
      router.push(`/dashboard/tests/${data.quiz.id}`);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Generation failed", "error");
    } finally {
      setBuilding(false);
    }
  };

  const remove = async (quiz: QuizRow) => {
    const previous = items;
    setItems((list) => list.filter((row) => row.id !== quiz.id));
    setDeleting(quiz.id);
    try {
      await api(`/api/quizzes/${quiz.id}`, { method: "DELETE" });
      toast.push("Test deleted", "info");
    } catch (err) {
      setItems(previous);
      toast.push(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="card animate-fade-up p-5">
          <h3 className="section-title">Build a new test</h3>
          <p className="muted">Questions are synthesised from a note set you&apos;ve already uploaded.</p>

          {notes.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-5 text-center">
              <p className="text-2xl">✎</p>
              <p className="mt-2 text-sm font-semibold text-slate-800">You need notes first</p>
              <p className="mt-1 text-sm text-slate-500">Upload a lecture and the generator turns it into questions.</p>
              <Link href="/dashboard/notes" className="btn-primary btn-sm mt-3">
                Upload notes
              </Link>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div>
                <label className="label" htmlFor="quizNote">
                  Source notes
                </label>
                <select id="quizNote" className="input" value={noteId} onChange={(e) => setNoteId(e.target.value)}>
                  {notes.map((note) => (
                    <option key={note.id} value={note.id}>
                      {note.title} · {note.wordCount} words
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="label">Difficulty</span>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    { id: "quick", label: "Quick recall", hint: "Cloze + true/false" },
                    { id: "mixed", label: "Mixed", hint: "All question types" },
                    { id: "deep", label: "Deep", hint: "Definitions + essays" },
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
                <label className="label" htmlFor="quizCount">
                  Questions · {count}
                </label>
                <input id="quizCount" type="range" min="3" max="12" value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full accent-indigo-600" />
              </div>

              <button onClick={build} className="btn-primary w-full py-3" disabled={building}>
                {building ? <Spinner /> : "◉"} {building ? "Writing questions…" : "Generate test"}
              </button>
            </div>
          )}
        </section>

        <section className="card animate-fade-up p-5">
          <h3 className="section-title">Recall performance</h3>
          <p className="muted">Average of your best score per generated test.</p>
          <div className="mt-4">
            <div className="flex items-end justify-between">
              <span className="text-4xl font-black tracking-tight text-slate-900">{bestOverall}%</span>
              <span className="text-xs text-slate-500">{totalAttempts} attempts logged</span>
            </div>
            <div className="mt-3">
              <ProgressBar value={bestOverall} tone={bestOverall >= 80 ? "emerald" : bestOverall >= 50 ? "indigo" : "amber"} />
            </div>
          </div>
          <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
            {attempts.slice(0, 5).map((attempt) => {
              const quiz = items.find((q) => q.id === attempt.quizId);
              const pct = attempt.total ? Math.round((attempt.score / attempt.total) * 100) : 0;
              return (
                <div key={attempt.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  <span className="truncate font-medium text-slate-700">{quiz?.title ?? "Practice test"}</span>
                  <span className={`ml-2 shrink-0 font-bold ${pct >= 80 ? "text-emerald-600" : pct >= 50 ? "text-amber-600" : "text-rose-600"}`}>
                    {attempt.score}/{attempt.total}
                  </span>
                </div>
              );
            })}
            {attempts.length === 0 ? <p className="text-sm text-slate-500">No attempts yet — take your first test.</p> : null}
          </div>
        </section>
      </div>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Your test bank</h3>
        {items.length === 0 ? (
          <EmptyState
            icon="◉"
            title="No tests generated yet"
            description="Pick a note set above and StudyForge will write definition, cloze, true/false and short-answer questions from your own material."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((quiz) => {
              const palette = colorOf(quiz.course?.color);
              return (
                <article key={quiz.id} className="card animate-fade-up flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {quiz.course ? <span className={`badge ${palette.chip}`}>{quiz.course.code}</span> : <span className="badge bg-slate-100 text-slate-500">General</span>}
                      <h4 className="mt-2 text-sm font-bold leading-snug text-slate-900">{quiz.title}</h4>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {quiz.difficulty} · {quiz.questions.length} questions · {relativeTime(quiz.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex gap-2 text-[11px]">
                    <span className="badge bg-slate-100 text-slate-600">{quiz.attemptCount} attempts</span>
                    <span className={`badge ${quiz.bestScore >= 80 ? "bg-emerald-50 text-emerald-700" : quiz.bestScore > 0 ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500"}`}>
                      Best {quiz.bestScore}%
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                    <Link href={`/dashboard/tests/${quiz.id}`} className="btn-primary btn-sm flex-1">
                      {quiz.attemptCount ? "Retake" : "Take test"}
                    </Link>
                    <ConfirmButton
                      onConfirm={() => remove(quiz)}
                      className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50"
                      prompt="Confirm?"
                      label={deleting === quiz.id ? "…" : "Delete"}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
