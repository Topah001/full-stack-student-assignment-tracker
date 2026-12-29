import assert from "node:assert/strict";
import { test } from "node:test";
import { mayAsk, mayMail } from "./mail-limits";
import { resetRecipient } from "./reset-recipient";
import { checkResetToken, createResetToken, RESET_MINUTES, resetTokenUserId } from "./reset-token";

const user = { id: "11111111-2222-4333-8444-555555555555", email: "a@example.test", passwordHash: "salt:hash" };
const NOW = 1_800_000_000_000;

test("a reset link works until it expires", () => {
  const token = createResetToken(user, "secret", NOW);
  assert.equal(resetTokenUserId(token), user.id);
  assert.equal(checkResetToken(token, user, "secret", NOW + (RESET_MINUTES - 1) * 60_000), true);
  assert.equal(checkResetToken(token, user, "secret", NOW + RESET_MINUTES * 60_000), false);
});

test("a changed password, email, account, secret or link is refused", () => {
  const token = createResetToken(user, "secret", NOW);
  const [id, expires, signature] = token.split(".");
  assert.equal(checkResetToken(token, { ...user, passwordHash: "salt:new" }, "secret", NOW), false);
  assert.equal(checkResetToken(token, { ...user, email: "b@example.test" }, "secret", NOW), false);
  assert.equal(checkResetToken(token, { ...user, id: user.id.replace("1", "2") }, "secret", NOW), false);
  assert.equal(checkResetToken(token, user, "other", NOW), false);
  assert.equal(checkResetToken(token, user, "", NOW), false);
  assert.equal(checkResetToken(`${id}.${Number(expires) + 1}.${signature}`, user, "secret", NOW), false);
  for (const bad of [`${id}.${expires}.`, `${id}.${expires}`, "x.y.z", "", null, 5, "a".repeat(500)]) {
    assert.equal(typeof bad === "string" && checkResetToken(bad, user, "secret", NOW), false);
  }
  assert.throws(() => createResetToken(user, "", NOW));
});

test("links never go to the made-up studyforge.app addresses", () => {
  const student = { email: "s@uni.test", role: "student", status: "active", trialKind: "registered" };
  assert.equal(resetRecipient(student, "owner@mail.test"), "s@uni.test");
  assert.equal(resetRecipient({ ...student, email: "admin@studyforge.app", role: "admin" }, "owner@mail.test"), "owner@mail.test");
  assert.equal(resetRecipient({ ...student, email: "admin@studyforge.app", role: "admin" }, ""), null);
  assert.equal(resetRecipient({ ...student, email: "head@uni.test", role: "admin" }, "owner@mail.test"), "head@uni.test");
  assert.equal(resetRecipient({ ...student, email: "x@studyforge.app" }, "owner@mail.test"), null);
  assert.equal(resetRecipient({ ...student, email: "maya.okafor@northgate.edu" }, "owner@mail.test"), null);
  assert.equal(resetRecipient({ ...student, trialKind: "guest" }, "owner@mail.test"), null);
  assert.equal(resetRecipient({ ...student, status: "suspended" }, "owner@mail.test"), null);
});

const HOUR = 3_600_000;

test("emails are limited for each account: 3 an hour and 6 a day", () => {
  const ask = (now: number) => mayMail("one", { now });
  assert.deepEqual([1, 2, 3, 4].map(() => ask(NOW)), [true, true, true, false]);
  assert.deepEqual([1, 2, 3].map(() => ask(NOW + 2 * HOUR)), [true, true, true]);
  assert.equal(ask(NOW + 4 * HOUR), false);
  assert.equal(ask(NOW + 25 * HOUR), true);
});

test("using up the students' daily emails never blocks an admin", () => {
  const now = NOW + 100 * HOUR;
  for (let i = 0; i < 100; i += 1) assert.equal(mayMail(`student-${i}`, { now }), true);
  assert.equal(mayMail("one-more", { now }), false);
  assert.equal(mayMail("the-admin", { admin: true, now }), true);
});

test("one network can ask 20 times an hour", () => {
  for (let i = 0; i < 20; i += 1) assert.equal(mayAsk("10.0.0.1", NOW), true);
  assert.equal(mayAsk("10.0.0.1", NOW), false);
  assert.equal(mayAsk("10.0.0.2", NOW), true);
});
