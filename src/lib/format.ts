export function relativeTime(value: string | Date | null | undefined): string {
  if (!value) return "No date";
  const date = typeof value === "string" ? new Date(value) : value;
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const min = Math.round(abs / 60000);
  const hour = Math.round(abs / 3600000);
  const day = Math.round(abs / 86400000);

  let text: string;
  if (min < 60) text = `${min || 1}m`;
  else if (hour < 24) text = `${hour}h`;
  else if (day < 30) text = `${day}d`;
  else text = `${Math.round(day / 30)}mo`;

  return diff < 0 ? `${text} ago` : `in ${text}`;
}

export function dueLabel(value: string | Date | null | undefined): {
  text: string;
  tone: "overdue" | "today" | "soon" | "later" | "none";
} {
  if (!value) return { text: "No deadline", tone: "none" };
  const date = typeof value === "string" ? new Date(value) : value;
  const diffDays = Math.ceil((date.getTime() - Date.now()) / 86400000);
  const nice = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (diffDays < 0) return { text: `Overdue · ${nice}`, tone: "overdue" };
  if (diffDays === 0) return { text: `Due today`, tone: "today" };
  if (diffDays === 1) return { text: `Due tomorrow`, tone: "soon" };
  if (diffDays <= 3) return { text: `${nice} · ${diffDays}d`, tone: "soon" };
  return { text: nice, tone: "later" };
}

export const STATUS_META: Record<string, { label: string; badge: string; dot: string }> = {
  todo: { label: "To do", badge: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
  in_progress: { label: "In progress", badge: "bg-indigo-50 text-indigo-700", dot: "bg-indigo-500" },
  submitted: { label: "Submitted", badge: "bg-sky-50 text-sky-700", dot: "bg-sky-500" },
  graded: { label: "Graded", badge: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
};

export const PRIORITY_META: Record<string, { label: string; badge: string }> = {
  low: { label: "Low", badge: "bg-slate-100 text-slate-600" },
  medium: { label: "Medium", badge: "bg-amber-50 text-amber-700" },
  high: { label: "High", badge: "bg-rose-50 text-rose-700" },
};

export const TYPE_ICONS: Record<string, string> = {
  homework: "📝",
  "problem-set": "🧮",
  essay: "✍️",
  project: "🛠️",
  lab: "🔬",
  reading: "📖",
  quiz: "🧠",
  report: "📊",
};

export const COURSE_COLORS: Record<string, { chip: string; solid: string; ring: string }> = {
  indigo: { chip: "bg-indigo-50 text-indigo-700", solid: "bg-indigo-500", ring: "ring-indigo-200" },
  violet: { chip: "bg-violet-50 text-violet-700", solid: "bg-violet-500", ring: "ring-violet-200" },
  sky: { chip: "bg-sky-50 text-sky-700", solid: "bg-sky-500", ring: "ring-sky-200" },
  emerald: { chip: "bg-emerald-50 text-emerald-700", solid: "bg-emerald-500", ring: "ring-emerald-200" },
  amber: { chip: "bg-amber-50 text-amber-700", solid: "bg-amber-500", ring: "ring-amber-200" },
  rose: { chip: "bg-rose-50 text-rose-700", solid: "bg-rose-500", ring: "ring-rose-200" },
};

export function colorOf(color: string | null | undefined) {
  return COURSE_COLORS[color ?? "indigo"] ?? COURSE_COLORS.indigo;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function toDatetimeLocal(value: string | Date | null | undefined): string {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value) : value;
  const pad = (n: number) => `${n}`.padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
