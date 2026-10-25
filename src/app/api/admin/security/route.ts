import { fail, json, readBody } from "@/lib/api";
import { audit, withAdmin } from "@/lib/admin";
import { clearSecurityEvents, securitySnapshot, unbanIp, unlockAccount } from "@/lib/security-events";
import { text } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return withAdmin(request, async () => json(securitySnapshot()));
}

export async function POST(request: Request) {
  return withAdmin(request, async (admin, ip) => {
    const body = await readBody(request);
    switch (body.action) {
      case "unban": {
        const target = text(body.ip, "IP", { required: true, max: 64 });
        if (!unbanIp(target)) return fail("That IP isn't banned.", 404);
        await audit(admin, ip, "security.unban", { type: "ip", id: target, label: target });
        return json({ message: `Ban lifted for ${target}.` });
      }
      case "unlock": {
        const email = text(body.email, "Email", { required: true, max: 254 }).toLowerCase();
        if (!unlockAccount(email)) return fail("That account isn't locked.", 404);
        await audit(admin, ip, "security.unlock", { type: "user", label: email });
        return json({ message: `${email} can sign in again.` });
      }
      case "clear": {
        const cleared = clearSecurityEvents();
        await audit(admin, ip, "security.clear", { type: "security" }, { eventsCleared: cleared });
        return json({ message: `Cleared ${cleared} event(s).` });
      }
      default:
        return fail("Unknown action.");
    }
  });
}
