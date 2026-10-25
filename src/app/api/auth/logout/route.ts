import { destroySession, getSessionUser } from "@/lib/auth";
import { json } from "@/lib/api";

export async function POST() {
  await destroySession();
  return json({ ok: true });
}

export async function GET() {
  const user = await getSessionUser();
  return json({ user });
}
