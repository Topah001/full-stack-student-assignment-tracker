import { ValidationError } from "@/lib/validation";

/** Largest request body the API accepts, in bytes. */
export const MAX_BODY_BYTES = 1_000_000;

function tooLarge(): ValidationError {
  const error = new ValidationError("Request body too large.");
  error.status = 413;
  return error;
}

/**
 * Reads the request body as text and stops once it passes `maxBytes`. The Content-Length header is
 * checked first as a fast path, but the stream is still counted because a chunked request has none.
 */
export async function readLimitedText(request: Request, maxBytes = MAX_BODY_BYTES): Promise<string> {
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > maxBytes) throw tooLarge();
  if (!request.body) return "";

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Like readBody for optional bodies: an empty or invalid body gives {}, but an oversized one is still
 * refused with 413.
 */
export async function readOptionalJsonObject(request: Request): Promise<Record<string, unknown>> {
  const raw = await readLimitedText(request);
  try {
    return parseJsonObject(raw);
  } catch {
    return {};
  }
}

/** Parses a JSON body that must be an object. Throws ValidationError for anything else. */
export function parseJsonObject(raw: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ValidationError("Invalid JSON body.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ValidationError("Request body must be a JSON object.");
  }
  return parsed as Record<string, unknown>;
}
