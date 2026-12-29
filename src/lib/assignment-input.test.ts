import { test } from "node:test";
import assert from "node:assert/strict";
import { clampProgress, parseChoice, parseEstimatedHours, parseGrade } from "@/lib/assignment-input";
import { ASSIGNMENT_PRIORITIES, ASSIGNMENT_STATUSES } from "@/lib/assignment-input";

test("grade accepts empty values and whole numbers from 0 to 100", () => {
  assert.equal(parseGrade(undefined), null);
  assert.equal(parseGrade(null), null);
  assert.equal(parseGrade(""), null);
  assert.equal(parseGrade(0), 0);
  assert.equal(parseGrade(100), 100);
  assert.equal(parseGrade("88"), 88);
  assert.equal(parseGrade(" 75 "), 75);
});

test("grade refuses decimals, out-of-range numbers and text", () => {
  for (const bad of ["88.5", "abc", 101, -1, 1e10, 2.5, NaN, true, {}]) {
    assert.throws(() => parseGrade(bad), /whole number from 0 to 100/, `expected refusal for ${String(bad)}`);
  }
});

test("choice fields keep allowed values and refuse anything else rather than storing it", () => {
  assert.equal(parseChoice("essay", ["essay", "lab"] as const, "Type", "homework"), "essay");
  assert.equal(parseChoice(undefined, ["essay", "lab"] as const, "Type", "homework"), "homework");
  assert.throws(() => parseChoice("<script>", ASSIGNMENT_PRIORITIES, "Priority", "medium"), /not one of the allowed/);
  assert.throws(() => parseChoice(["high"], ASSIGNMENT_PRIORITIES, "Priority", "medium"), /not one of the allowed/);
  assert.equal(parseChoice("graded", ASSIGNMENT_STATUSES, "Status", "todo"), "graded");
});

test("estimated hours must be between 0.5 and 500", () => {
  assert.equal(parseEstimatedHours(undefined, 2), 2);
  assert.equal(parseEstimatedHours("1.5", 2), 1.5);
  assert.throws(() => parseEstimatedHours("0", 2), /between 0.5 and 500/);
  assert.throws(() => parseEstimatedHours("501", 2), /between 0.5 and 500/);
  assert.throws(() => parseEstimatedHours("soon", 2), /between 0.5 and 500/);
});

test("progress is clamped to 0 to 100 and falls back when missing", () => {
  assert.equal(clampProgress(undefined, 40), 40);
  assert.equal(clampProgress(150, 0), 100);
  assert.equal(clampProgress(-5, 0), 0);
  assert.equal(clampProgress(33.6, 0), 34);
  assert.equal(clampProgress("nope", 20), 20);
});
