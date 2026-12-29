import { test } from "node:test";
import assert from "node:assert/strict";
import { isOverdue } from "@/lib/overdue";

const NOW = Date.parse("2026-12-29T12:00:00Z");
const PAST = "2026-12-28T12:00:00Z";
const FUTURE = "2026-12-30T12:00:00Z";

test("an open assignment past its deadline is overdue", () => {
  assert.equal(isOverdue(PAST, "todo", NOW), true);
  assert.equal(isOverdue(PAST, "in_progress", NOW), true);
  assert.equal(isOverdue(new Date(PAST), "in_progress", NOW), true);
});

test("submitted and graded work is never overdue", () => {
  assert.equal(isOverdue(PAST, "submitted", NOW), false);
  assert.equal(isOverdue(PAST, "graded", NOW), false);
});

test("future, missing or invalid deadlines are not overdue", () => {
  assert.equal(isOverdue(FUTURE, "todo", NOW), false);
  assert.equal(isOverdue(null, "todo", NOW), false);
  assert.equal(isOverdue(undefined, "todo", NOW), false);
  assert.equal(isOverdue("not a date", "todo", NOW), false);
});
