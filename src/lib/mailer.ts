import nodemailer from "nodemailer";

/**
 * Sends email through the owner's own mailbox. Off until SMTP_USER and SMTP_PASS are set; Gmail is
 * assumed unless SMTP_HOST says otherwise. Gmail needs an app password, not the normal one.
 */
const env = process.env;
const host = env.SMTP_HOST?.trim() || "smtp.gmail.com";
const user = env.SMTP_USER?.trim() ?? "";
// Google shows app passwords in groups of four, and people paste the spaces too.
const pass = host === "smtp.gmail.com" ? (env.SMTP_PASS ?? "").replace(/\s+/g, "") : (env.SMTP_PASS ?? "");
const ports = env.SMTP_PORT ? [Number(env.SMTP_PORT)] : [465, 587];

export const mailReady = Boolean(user && pass);
/** Signs reset links together with the password hash (src/lib/reset-token.ts). */
export const mailSecret = pass;
/** The owner's mailbox: gets the admin's reset link and the test email. */
export const ownerEmail = env.ADMIN_RECOVERY_EMAIL?.trim() || user;

const LIVE_URL = "https://full-stack-student-assignment-tracker.pxxlspace.cv";
/**
 * The address used in links. Never taken from the request: a forged Host header would otherwise
 * send people a real reset link that points at someone else's site.
 */
export const appUrl = (env.APP_URL?.trim() || (env.NODE_ENV === "production" ? LIVE_URL : "http://localhost:3000")).replace(/\/+$/, "");

export type MailResult = { ok: true } | { ok: false; reason: string };

export async function sendMail(message: { to: string; subject: string; text: string }): Promise<MailResult> {
  if (!mailReady) return { ok: false, reason: "Email is not set up. Add SMTP_USER and SMTP_PASS on the host." };
  let reason = "";
  for (const port of ports) {
    const transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      // Never send the mailbox password over an open connection, except to a test server at 127.0.0.1.
      requireTLS: host !== "127.0.0.1",
      auth: { user, pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    try {
      await transport.sendMail({ from: { name: "StudyForge", address: user }, ...message });
      return { ok: true };
    } catch (error) {
      const { code = "", message: detail = "" } = error as { code?: string; message?: string };
      console.error(`[mail] port ${port} failed`, code, detail.slice(0, 200));
      if (code === "EAUTH") {
        return { ok: false, reason: "The mailbox refused the password. For Gmail, use an app password in SMTP_PASS." };
      }
      if (!["ETIMEDOUT", "ECONNECTION", "ESOCKET", "ECONNREFUSED", "EDNS"].includes(code)) {
        return { ok: false, reason: "The mail server refused the message." };
      }
      reason = "This host could not reach the mail server.";
    } finally {
      transport.close();
    }
  }
  return { ok: false, reason };
}
