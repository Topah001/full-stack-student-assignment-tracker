import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications, users } from "@/db/schema";
import { json, readBody } from "@/lib/api";
import { audit, withAdmin } from "@/lib/admin";
import { oneOf, safeHref, text } from "@/lib/validation";

const AUDIENCES = ["all", "students", "admins"] as const;

/** Sends an announcement to every active account in the chosen audience as an in-app notification. */
export async function POST(request: Request) {
  return withAdmin(request, async (admin, ip) => {
    const body = await readBody(request);
    const title = text(body.title, "Title", { required: true, min: 3, max: 120 });
    const message = text(body.body, "Message", { required: true, min: 5, max: 600 });
    const audience = oneOf(body.audience, AUDIENCES, "students");
    const href = safeHref(body.href);

    const filters = [eq(users.status, "active")];
    if (audience === "students") filters.push(eq(users.role, "student"));
    if (audience === "admins") filters.push(eq(users.role, "admin"));
    const recipients = await db.select({ id: users.id }).from(users).where(and(...filters));

    const broadcastId = crypto.randomUUID();
    for (let i = 0; i < recipients.length; i += 500) {
      const chunk = recipients.slice(i, i + 500);
      if (!chunk.length) continue;
      await db.insert(notifications).values(
        chunk.map((r) => ({
          userId: r.id,
          type: "info",
          title: `📣 ${title}`,
          body: message,
          href,
          dedupeKey: `broadcast:${broadcastId}:${r.id}`,
        })),
      );
    }

    await audit(
      admin,
      ip,
      "broadcast.send",
      { type: "broadcast", id: broadcastId, label: title },
      { audience, recipients: recipients.length, body: message, href },
    );

    return json({ broadcastId, recipients: recipients.length }, 201);
  });
}
