"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { colorOf } from "@/lib/format";
import type { CourseRef } from "@/lib/types";
import { ProgressBar, ProgressRing, Spinner, useToast } from "@/components/ui";

export type RunnerQuestion = {
  id: string;
  type: "mcq" | "truefalse" | "short";
  prompt: string;
  options: string[];
  topic: string;
  points: number;
};

export type GradedQuestion = {
  questionId: string;
  prompt: string;
  response: string;
  answer: string;
  correct: boolean;
  partial: number;
  feedback: string;
};

const TYPE_LABEL: Record<string, string> = { mcq: "Multiple choice", truefalse: "True / false", short: "Short answer" };

export function QuizRunner({
  quiz,
  questions,
  course,
}: {
  quiz: { id: string; title: string; difficulty: string; attemptCount: number; bestScore: number };
  questions: RunnerQuestion[];
  course: CourseRef;
}) {
  const toast = useToast();
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ graded: GradedQuestion[]; percent: number; previousBest: number } | null>(null);

  const current = questions[index];
  const palette = colorOf(course?.color);
  const answeredCount = questions.filter((q) => (answers[q.id] ?? "").trim().length > 0).length;

  const submit = async () => {
    setSubmitting(true);
    try {
      const data = await api<{ graded: GradedQuestion[]; percent: number; previousBest: number }>(
        `/api/quizzes/${quiz.id}/attempts`,
        { method: "POST", json: { answers } },
      );
      setResult(data);
      toast.push(`Scored ${data.percent}% — nice work`, data.percent >= 60 ? "success" : "info");
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Submission failed", "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    const correctCount = result.graded.filter((g) => g.correct).length;
    return (
      <div className="space-y-5">
        <div className="card animate-fade-up flex flex-wrap items-center justify-between gap-6 p-6">
          <div className="flex items-center gap-5">
            <ProgressRing value={result.percent} sublabel="score" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Attempt complete</p>
              <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-900">
                {correctCount} of {questions.length} correct
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {result.percent >= 80
                  ? "You've got this material — great recall."
                  : result.percent >= 50
                    ? "Solid base. Re-read the explanations below, then retake."
                    : "Go back to the summary and key points, then try again tomorrow."}
              </p>
              <p className="mt-1 text-xs text-slate-500">Previous best on this test: {result.previousBest}%</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setResult(null);
                setAnswers({});
                setIndex(0);
              }}
              className="btn-primary"
            >
              ⟳ Retake
            </button>
            <Link href="/dashboard/tests" className="btn-secondary">
              Test bank
            </Link>
            <Link href="/dashboard/notes" className="btn-ghost">
              Re-read notes
            </Link>
          </div>
        </div>

        <div className="space-y-3">
          {result.graded.map((item, position) => {
            const question = questions.find((q) => q.id === item.questionId);
            return (
              <article
                key={item.questionId}
                className={`card animate-fade-up border-l-4 p-5 ${item.correct ? "border-l-emerald-500" : "border-l-rose-500"}`}
              >
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white ${item.correct ? "bg-emerald-500" : "bg-rose-500"}`}>
                    {item.correct ? "✓" : "✕"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Q{position + 1} · {TYPE_LABEL[question?.type ?? "mcq"]} · {question?.topic ?? ""}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">{item.prompt}</p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Your answer</p>
                        <p className="mt-1 text-sm text-slate-700">{item.response || "— blank —"}</p>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Expected</p>
                        <p className="mt-1 text-sm text-emerald-900">{item.answer}</p>
                      </div>
                    </div>
                    <p className="mt-3 rounded-xl bg-indigo-50/70 p-3 text-sm leading-relaxed text-indigo-900">💡 {item.feedback}</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link href="/dashboard/tests" className="hover:text-slate-800">
          ← Test bank
        </Link>
      </div>

      <header className="card animate-fade-up p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {course ? <span className={`badge ${palette.chip}`}>{course.code}</span> : null}
              <span className="badge bg-slate-100 text-slate-600">{quiz.difficulty}</span>
              <span className="badge bg-slate-100 text-slate-600">{quiz.attemptCount} prior attempts</span>
            </div>
            <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900">{quiz.title}</h2>
          </div>
          <div className="w-full sm:w-56">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                Question {index + 1} of {questions.length}
              </span>
              <span>{answeredCount} answered</span>
            </div>
            <div className="mt-2">
              <ProgressBar value={((index + 1) / questions.length) * 100} />
            </div>
          </div>
        </div>
      </header>

      <section className="card animate-fade-up p-6">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
          {TYPE_LABEL[current.type]} · {current.topic}
        </p>
        <h3 className="mt-2 text-lg font-semibold leading-relaxed text-slate-900">{current.prompt}</h3>

        {current.type === "short" ? (
          <textarea
            className="input mt-5 min-h-[140px] resize-y"
            placeholder="Answer in your own words — grading checks coverage of the key terms from your notes."
            value={answers[current.id] ?? ""}
            onChange={(e) => setAnswers((prev) => ({ ...prev, [current.id]: e.target.value }))}
          />
        ) : (
          <div className="mt-5 space-y-2">
            {current.options.map((option) => {
              const selected = answers[current.id] === option;
              return (
                <button
                  key={option}
                  onClick={() => setAnswers((prev) => ({ ...prev, [current.id]: option }))}
                  aria-pressed={selected}
                  className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition ${
                    selected ? "border-indigo-400 bg-indigo-50 text-indigo-900" : "border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${selected ? "border-indigo-500 bg-indigo-500 text-white" : "border-slate-300 text-slate-400"}`}>
                    {selected ? "✓" : ""}
                  </span>
                  <span className="leading-relaxed">{option}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="flex gap-2">
            <button onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className="btn-secondary">
              ← Previous
            </button>
            <button onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))} disabled={index === questions.length - 1} className="btn-secondary">
              Next →
            </button>
          </div>
          <div className="flex items-center gap-2">
            {index < questions.length - 1 ? (
              <button onClick={() => setIndex(questions.length - 1)} className="btn-ghost btn-sm">
                Skip to end
              </button>
            ) : null}
            <button onClick={submit} className="btn-primary" disabled={submitting}>
              {submitting ? <Spinner /> : null} Submit attempt
            </button>
          </div>
        </div>
      </section>

      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {questions.map((question, position) => {
          const done = (answers[question.id] ?? "").trim().length > 0;
          return (
            <button
              key={question.id}
              onClick={() => setIndex(position)}
              aria-label={`Question ${position + 1}${done ? ", answered" : ", not answered"}`}
              aria-current={position === index ? "step" : undefined}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-semibold transition ${
                position === index
                  ? "bg-slate-900 text-white"
                  : done
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-white text-slate-500 ring-1 ring-slate-200"
              }`}
            >
              {position + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}
