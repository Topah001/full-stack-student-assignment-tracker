import { ValidationError } from "@/lib/validation";

export const ASSIGNMENT_STATUSES = ["todo", "in_progress", "submitted", "graded"] as const;
export const ASSIGNMENT_TYPES = [
  "homework",
  "problem-set",
  "essay",
  "project",
  "lab",
  "reading",
  "quiz",
  "report",
] as const;
export const ASSIGNMENT_PRIORITIES = ["low", "medium", "high"] as const;

/** Grade is an optional whole percentage from 0 to 100. Text such as "88.5" or "abc" is refused. */
export function parseGrade(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 100) {
    throw new ValidationError("Grade must be a whole number from 0 to 100.");
  }
  return n;
}

/** Returns the value when it is one of the allowed choices, otherwise refuses it instead of guessing. */
export function parseChoice<T extends string>(value: unknown, allowed: readonly T[], field: string, fallback: T): T {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) return value as T;
  throw new ValidationError(`${field} is not one of the allowed options.`);
}

/** Estimated hours: 0.5 to 500. Missing values fall back, bad values are refused. */
export function parseEstimatedHours(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0.5 || n > 500) throw new ValidationError("Estimated hours must be between 0.5 and 500.");
  return n;
}

/** Progress is clamped to 0 to 100 (the slider can only produce valid values anyway). */
export function clampProgress(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}
