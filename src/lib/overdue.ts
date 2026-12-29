/** An assignment is overdue when its deadline has passed and it has not been submitted or graded. */
export function isOverdue(
  dueAt: string | Date | null | undefined,
  status: string,
  now: number = Date.now(),
): boolean {
  if (!dueAt) return false;
  if (status === "submitted" || status === "graded") return false;
  const due = new Date(dueAt).getTime();
  return !Number.isNaN(due) && due < now;
}
