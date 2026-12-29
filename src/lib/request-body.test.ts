import { test } from "node:test";
import assert from "node:assert/strict";
import { parseJsonObject, readLimitedText, readOptionalJsonObject } from "@/lib/request-body";

function postWithBody(body: string, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/test", { method: "POST", body, headers });
}

/** A body sent without Content-Length, the way a chunked request arrives. */
function chunkedRequest(chunks: string[]): Request {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Request("http://localhost/api/test", { method: "POST", body: stream, duplex: "half" } as RequestInit);
}

async function statusOf(promise: Promise<unknown>): Promise<number | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return (error as { status?: number }).status ?? null;
  }
}

test("reads a body that is within the limit", async () => {
  assert.equal(await readLimitedText(postWithBody('{"a":1}'), 100), '{"a":1}');
});

test("refuses a declared body that is over the limit", async () => {
  const request = postWithBody("x".repeat(50), { "content-length": "50" });
  assert.equal(await statusOf(readLimitedText(request, 10)), 413);
});

test("counts a chunked body with no Content-Length, which the header check cannot see", async () => {
  const request = chunkedRequest(["x".repeat(6), "x".repeat(6)]);
  assert.equal(await statusOf(readLimitedText(request, 10)), 413);
});

test("a chunked body within the limit is read whole, across chunk boundaries", async () => {
  const request = chunkedRequest(['{"na', 'me":"Ada"}']);
  assert.equal(await readLimitedText(request, 100), '{"name":"Ada"}');
});

test("parseJsonObject rejects arrays, primitives and invalid JSON", () => {
  assert.deepEqual(parseJsonObject('{"a":1}'), { a: 1 });
  assert.throws(() => parseJsonObject("[1]"), /JSON object/);
  assert.throws(() => parseJsonObject("42"), /JSON object/);
  assert.throws(() => parseJsonObject("{oops"), /Invalid JSON/);
});

test("readOptionalJsonObject gives {} for an empty or invalid body but still refuses an oversized one", async () => {
  assert.deepEqual(await readOptionalJsonObject(postWithBody("")), {});
  assert.deepEqual(await readOptionalJsonObject(postWithBody("not json")), {});
  assert.deepEqual(await readOptionalJsonObject(postWithBody('{"read":true}')), { read: true });
  assert.equal(await statusOf(readOptionalJsonObject(chunkedRequest(["y".repeat(2_000_000)]))), 413);
});
