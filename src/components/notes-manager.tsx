"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { api } from "@/lib/client";
import { colorOf } from "@/lib/format";
import type { CourseRow, NoteRow } from "@/lib/types";
import type { SupportedFileType } from "officeparser";
import { ConfirmButton, EmptyState, Modal, Spinner, useToast } from "@/components/ui";

const SAMPLE = `Photosynthesis converts light energy into chemical energy stored in glucose. The overall reaction consumes six molecules of carbon dioxide and six molecules of water to produce one molecule of glucose and six molecules of oxygen. The process happens in the chloroplast, which contains the pigment chlorophyll inside stacked membranes called thylakoids.

The light dependent reactions occur in the thylakoid membrane. Photosystem II absorbs photons and splits water in a process called photolysis, releasing electrons, protons and oxygen. The electrons travel along an electron transport chain, pumping protons into the thylakoid lumen and creating a proton gradient. Photosystem I re-energises the electrons and passes them to NADP plus, forming NADPH. ATP synthase uses the proton gradient to produce ATP by chemiosmosis.

The Calvin cycle takes place in the stroma and does not require light directly. The enzyme RuBisCO fixes carbon dioxide onto ribulose bisphosphate, producing a three carbon intermediate that is reduced using ATP and NADPH to form glyceraldehyde 3 phosphate. Approximately three turns of the cycle are needed to produce one molecule of G3P. Limiting factors on the rate of photosynthesis include light intensity, carbon dioxide concentration and temperature, with each factor becoming rate limiting above a certain threshold.`;

const MAX_FILE_BYTES = 10_000_000;
const MAX_NOTE_LENGTH = 60_000;
const FILE_TYPES: Record<string, SupportedFileType | "txt"> = {
  csv: "csv",
  docx: "docx",
  epub: "epub",
  html: "html",
  htm: "html",
  md: "md",
  markdown: "md",
  odg: "odg",
  odp: "odp",
  ods: "ods",
  odt: "odt",
  pdf: "pdf",
  pptx: "pptx",
  rtf: "rtf",
  tex: "tex",
  txt: "txt",
  xlsx: "xlsx",
};

export function NotesManager({
  initialNotes,
  courses,
}: {
  initialNotes: NoteRow[];
  courses: CourseRow[];
}) {
  const toast = useToast();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState(initialNotes);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  const [form, setForm] = useState({ title: "", courseId: "", content: "", generateQuiz: true });
  const [analysing, setAnalysing] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      items
        .filter((note) => (courseFilter === "all" ? true : note.courseId === courseFilter))
        .filter((note) =>
          query.trim()
            ? `${note.title} ${note.summary} ${note.topics.join(" ")} ${note.keywords.map((k) => k.term).join(" ")}`
                .toLowerCase()
                .includes(query.trim().toLowerCase())
            : true,
        ),
    [items, courseFilter, query],
  );

  const loadFile = async (file: File) => {
    setError(null);
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const fileType = FILE_TYPES[extension];
    if (!fileType) {
      setError("This document format isn't supported yet. Choose PDF, Office/OpenDocument, RTF, EPUB, HTML, CSV, Markdown or TXT.");
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("This file is too large. Choose a document smaller than 10 MB.");
      if (fileInput.current) fileInput.current.value = "";
      return;
    }

    setLoadingFile(true);
    try {
      let content: string;
      if (fileType === "txt") {
        content = (await file.text()).replace(/^\uFEFF/, "");
      } else {
        const { OfficeParser } = await import("officeparser");
        const document = await OfficeParser.parseOffice(file, {
          fileType: fileType === "md" && extension === "markdown" ? "md" : fileType,
          ocr: false,
          pdfWorkerSrc: new URL("/api/pdf-worker", window.location.href).toString(),
        });
        content = (await document.to("text")).value;
      }
      if (!content.trim()) {
        setError("No readable text was found. Image-only or scanned PDFs need OCR before they can be analysed.");
        return;
      }
      if (content.length > MAX_NOTE_LENGTH) {
        setError("This file has too much text. Keep note content under 60,000 characters.");
        return;
      }

      setForm((current) => ({
        ...current,
        title: file.name.replace(/\.[^.]+$/, "").trim() || current.title,
        content,
      }));
      setFileName(file.name);
    } catch {
      setError("This document couldn't be read. Check that it isn't damaged or password-protected, then try again.");
    } finally {
      setLoadingFile(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setAnalysing(true);
    setError(null);
    const payload = {
      title: form.title,
      courseId: form.courseId || null,
      content: form.content,
      generateQuiz: form.generateQuiz,
    };
    try {
      const data = await api<{ note: NoteRow }>("/api/notes", { method: "POST", json: payload });
      const course = courses.find((c) => c.id === form.courseId);
      setItems((list) => [{ ...data.note, course: course ? { name: course.name, code: course.code, color: course.color } : null }, ...list]);
      setOpen(false);
      setForm({ title: "", courseId: "", content: "", generateQuiz: true });
      setFileName("");
      toast.push("Notes analysed — summary, key points and a test are ready");
      router.push(`/dashboard/notes/${data.note.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyse these notes");
    } finally {
      setAnalysing(false);
    }
  };

  const remove = async (note: NoteRow) => {
    const previous = items;
    setItems((list) => list.filter((row) => row.id !== note.id));
    try {
      await api(`/api/notes/${note.id}`, { method: "DELETE" });
      toast.push("Note deleted", "info");
    } catch (err) {
      setItems(previous);
      toast.push(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  return (
    <div className="space-y-5">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <input
          className="input min-w-[200px] flex-1 py-2 text-xs"
          placeholder="Search notes, concepts, key points…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="input w-auto py-2 text-xs" value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}>
          <option value="all">All courses</option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.code} · {course.name}
            </option>
          ))}
        </select>
        <button onClick={() => setOpen(true)} className="btn-primary">
          ✎ Upload notes
        </button>
      </div>

      {filtered.length === 0 ? (
        items.length === 0 ? (
          <EmptyState
            icon="✎"
            title="No notes analysed yet"
            description="Upload a document or paste a lecture transcript, textbook section or your own scribbles. StudyForge extracts the summary, key points, concepts and matching video lessons."
            action={
              <button onClick={() => setOpen(true)} className="btn-primary">
                Analyse your first note set
              </button>
            }
          />
        ) : (
          <EmptyState icon="🔍" title="No matches" description="Try a different concept or clear the filters." action={<button className="btn-secondary" onClick={() => { setQuery(""); setCourseFilter("all"); }}>Reset</button>} />
        )
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((note) => {
            const palette = colorOf(note.course?.color);
            return (
              <article key={note.id} className="card animate-fade-up flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {note.course ? <span className={`badge ${palette.chip}`}>{note.course.code}</span> : <span className="badge bg-slate-100 text-slate-500">General</span>}
                    <h3 className="mt-2 text-base font-bold leading-snug tracking-tight text-slate-900">{note.title}</h3>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {note.wordCount} words · {note.readingMinutes} min read
                    </p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 text-sm text-white">
                    ✎
                  </span>
                </div>

                <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-slate-600">{note.summary}</p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {note.topics.slice(0, 3).map((topic) => (
                    <span key={topic} className="badge bg-slate-100 text-slate-600">
                      #{topic}
                    </span>
                  ))}
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                  <Link href={`/dashboard/notes/${note.id}`} className="btn-secondary btn-sm flex-1">
                    Open
                  </Link>
                  <Link href="/dashboard/tests" className="btn-ghost btn-sm">
                    Tests
                  </Link>
                  <ConfirmButton
                    onConfirm={() => remove(note)}
                    className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50"
                    prompt="Also deletes its tests?"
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
        title="Upload lecture notes"
        description="Choose a document from your device or paste notes below. Files are read in your browser; only the extracted text is saved when you analyse it."
        wide
      >
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="noteTitle">
                Title
              </label>
              <input
                id="noteTitle"
                className="input"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Photosynthesis — Lecture 4"
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="noteCourse">
                Course
              </label>
              <select id="noteCourse" className="input" value={form.courseId} onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value }))}>
                <option value="">No course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code} · {course.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="label" htmlFor="noteContent">
                Note content
              </label>
              <button type="button" className="btn-ghost btn-sm" onClick={() => {
                setFileName("");
                setForm((f) => ({ ...f, title: f.title || "Photosynthesis — Lecture 4", content: SAMPLE }));
              }}>
                Load sample text
              </button>
            </div>
            <div
              className={`mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 transition ${
                draggingFile ? "border-indigo-400 bg-indigo-50" : "border-slate-300 bg-slate-50/60"
              }`}
              onDragOver={(event) => {
                event.preventDefault();
                setDraggingFile(true);
              }}
              onDragLeave={(event) => {
                if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
                  setDraggingFile(false);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDraggingFile(false);
                const file = event.dataTransfer.files[0];
                if (file) void loadFile(file);
              }}
            >
              <input
                ref={fileInput}
                className="sr-only"
                type="file"
                accept=".pdf,.docx,.pptx,.xlsx,.odt,.odp,.ods,.odg,.rtf,.epub,.tex,.html,.htm,.csv,.md,.markdown,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/markdown,text/csv"
                aria-label="Choose a note file from your device"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) void loadFile(file);
                }}
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-700">
                  {loadingFile ? "Reading your file…" : fileName ? `Ready to analyse: ${fileName}` : "Have notes saved on your device?"}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {fileName
                    ? "Its text has been added below. Review or edit it before analysing."
                    : "Drop a file here or browse · PDF, Word, PowerPoint, spreadsheets and more · up to 10 MB"}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary shrink-0"
                onClick={() => fileInput.current?.click()}
                disabled={loadingFile || analysing}
              >
                {loadingFile ? <Spinner /> : null}
                {fileName ? "Choose another" : "Browse files"}
              </button>
            </div>
            <textarea
              id="noteContent"
              className="input min-h-[220px] resize-y font-mono text-[13px] leading-relaxed"
              value={form.content}
              onChange={(e) => {
                setForm((f) => ({ ...f, content: e.target.value }));
                setFileName("");
              }}
              placeholder="Paste your lecture transcript, textbook section or handwritten transcription here…"
              required
            />
            <p className="mt-1.5 text-[11px] text-slate-400">
              {form.content.trim()
                ? `${form.content.trim().split(/\s+/).length} words · ${form.content.length.toLocaleString()} / ${MAX_NOTE_LENGTH.toLocaleString()} characters`
                : "At least a couple of paragraphs works best."}
            </p>
          </div>

          <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3">
            <input
              type="checkbox"
              className="h-4 w-4 accent-indigo-600"
              checked={form.generateQuiz}
              onChange={(e) => setForm((f) => ({ ...f, generateQuiz: e.target.checked }))}
            />
            <span className="text-sm text-slate-700">
              Also generate a practice test from these notes
              <span className="block text-xs text-slate-500">Definition, cloze and short-answer questions built from your own material.</span>
            </span>
          </label>

          {error ? <p className="text-sm font-medium text-rose-600">{error}</p> : null}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={analysing || loadingFile}>
              {analysing ? <Spinner /> : null}
              {analysing ? "Analysing…" : "Analyse notes"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
