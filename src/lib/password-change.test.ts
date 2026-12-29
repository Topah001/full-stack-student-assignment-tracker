import assert from "node:assert/strict";
import { test } from "node:test";
import { newPassword } from "./password-change";

test("accepts a changed password that follows the sign-up rules", () => {
  assert.deepEqual(newPassword({ currentPassword: "old", newPassword: "better pass 1" }), { current: "old", next: "better pass 1" });
});

test("refuses missing, weak, long, unchanged and wrongly typed passwords", () => {
  const bad: [Record<string, unknown>, RegExp][] = [
    [{ newPassword: "better pass 1" }, /current password/],
    [{ currentPassword: "old" }, /new password/],
    [{ currentPassword: "old", newPassword: "short1" }, /8 characters/],
    [{ currentPassword: "old", newPassword: "lettersonly" }, /one number/],
    [{ currentPassword: "old", newPassword: "a1".repeat(200) }, /too long/],
    [{ currentPassword: "same pass 1", newPassword: "same pass 1" }, /different/],
    [{ currentPassword: { $ne: "" }, newPassword: "better pass 1" }, /current password/],
  ];
  for (const [body, message] of bad) assert.throws(() => newPassword(body), message);
});
