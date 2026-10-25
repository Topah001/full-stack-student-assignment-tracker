import { json, readBody, withUser } from "@/lib/api";
import { clampOffset, syncInbox } from "@/lib/email-service";
import { syncDeadlineNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withUser(async (user) => {
    const body = await readBody(request).catch(() => ({}) as Record<string, unknown>);
    const result = await syncInbox(user.id, clampOffset(body.tzOffset));
    await syncDeadlineNotifications(user.id);
    return json(result);
  });
}
