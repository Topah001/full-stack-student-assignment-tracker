export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json: body, ...rest } = init ?? {};
  const headers = new Headers(rest.headers);
  // Anti-CSRF marker checked by src/proxy.ts on every state-changing API call.
  headers.set("X-Requested-With", "StudyForge");
  if (body !== undefined) headers.set("Content-Type", "application/json");

  const response = await fetch(url, {
    ...rest,
    headers,
    credentials: "same-origin",
    body: body !== undefined ? JSON.stringify(body) : rest.body,
  }).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("Could not reach StudyForge. Check your connection and try again.");
  });

  const text = await response.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }
  if (!response.ok) {
    const message =
      typeof data === "object" && data && "error" in data
        ? String((data as { error: unknown }).error)
        : response.status === 429
          ? "You're going a bit fast — wait a moment and try again."
          : "Request failed";
    throw new Error(message);
  }
  return data as T;
}
