import { test } from "node:test";
import assert from "node:assert/strict";
import { isDemoMode } from "@/lib/demo-mode";

test("an explicit DEMO_MODE flag always wins", () => {
  assert.equal(isDemoMode({ DEMO_MODE: "true", NODE_ENV: "production" }), true);
  assert.equal(isDemoMode({ DEMO_MODE: "1", NODE_ENV: "production" }), true);
  assert.equal(isDemoMode({ DEMO_MODE: "false", NODE_ENV: "development" }), false);
  assert.equal(isDemoMode({ DEMO_MODE: " TRUE ", NODE_ENV: "production" }), true);
});

test("demo mode is off in production unless it is switched on explicitly", () => {
  assert.equal(isDemoMode({ NODE_ENV: "production" }), false);
  assert.equal(isDemoMode({ DEMO_MODE: "", NODE_ENV: "production" }), false);
});

test("demo mode is on for local development without a flag", () => {
  assert.equal(isDemoMode({ NODE_ENV: "development" }), true);
  assert.equal(isDemoMode({}), true);
});
