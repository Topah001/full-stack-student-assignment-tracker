import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { courses, emails, reminders, type Email, type EmailExtraction } from "@/db/schema";
import { pushNotifications } from "@/lib/notifications";

/* -------------------------------------------------------------------------- */
/*  Timezone helpers                                                          */
/*  tzOffset = browser's Date#getTimezoneOffset() (minutes, UTC − local).     */
/*  "Wall" dates are UTC Date objects whose UTC fields hold local clock time. */
/* -------------------------------------------------------------------------- */

const DAY = 86_400_000;
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function clampOffset(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= -840 && n <= 840 ? Math.round(n) : 0;
}

const toWall = (instant: Date, offset: number) => new Date(instant.getTime() - offset * 60_000);
const fromWall = (y: number, mo: number, d: number, h: number, mi: number, offset: number) =>
  new Date(Date.UTC(y, mo, d, h, mi) + offset * 60_000);

export function formatWhen(iso: string | Date, offset: number, allDay = false): string {
  const wall = toWall(typeof iso === "string" ? new Date(iso) : iso, offset);
  const date = `${SHORT_DAYS[wall.getUTCDay()]} ${wall.getUTCDate()} ${SHORT_MONTHS[wall.getUTCMonth()]}`;
  if (allDay) return date;
  const h = wall.getUTCHours();
  const m = wall.getUTCMinutes();
  return `${date}, ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/* -------------------------------------------------------------------------- */
/*  Extraction                                                                */
/* -------------------------------------------------------------------------- */

type Hit<T> = { index: number; value: T };

function findTimes(text: string): Hit<{ hour: number; minute: number }>[] {
  const hits: Hit<{ hour: number; minute: number }>[] = [];
  const twelve = /\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/gi;
  for (const m of text.matchAll(twelve)) {
    let hour = Number(m[1]) % 12;
    if (/p/i.test(m[3])) hour += 12;
    hits.push({ index: m.index ?? 0, value: { hour, minute: Number(m[2] ?? 0) } });
  }
  for (const m of text.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*[ap]\.?m)/gi)) {
    hits.push({ index: m.index ?? 0, value: { hour: Number(m[1]), minute: Number(m[2]) } });
  }
  for (const m of text.matchAll(/\bnoon\b/gi)) hits.push({ index: m.index ?? 0, value: { hour: 12, minute: 0 } });
  for (const m of text.matchAll(/\bmidnight\b/gi)) hits.push({ index: m.index ?? 0, value: { hour: 23, minute: 59 } });
  return hits.sort((a, b) => a.index - b.index);
}

type DateHit = { y: number; mo: number; d: number };

function findDates(text: string, base: Date): Hit<DateHit>[] {
  const hits: Hit<DateHit>[] = [];
  const by = base.getUTCFullYear();
  const bm = base.getUTCMonth();
  const bd = base.getUTCDate();
  const dow = base.getUTCDay();
  const fromOffset = (days: number): DateHit => {
    const t = new Date(Date.UTC(by, bm, bd) + days * DAY);
    return { y: t.getUTCFullYear(), mo: t.getUTCMonth(), d: t.getUTCDate() };
  };

  for (const m of text.matchAll(/\b(today|tonight|this (?:morning|afternoon|evening))\b/gi)) hits.push({ index: m.index ?? 0, value: fromOffset(0) });
  for (const m of text.matchAll(/\btomorrow\b/gi)) hits.push({ index: m.index ?? 0, value: fromOffset(1) });

  const weekdayRe = /\b(?:(every|next|this|on)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)(s)?\b/gi;
  for (const m of text.matchAll(weekdayRe)) {
    if (m[1]?.toLowerCase() === "every" || m[3]) continue; // recurrence, handled separately
    const target = WEEKDAYS.indexOf(m[2].toLowerCase());
    let ahead = (target - dow + 7) % 7;
    if (ahead === 0) ahead = m[1]?.toLowerCase() === "this" ? 0 : 7;
    hits.push({ index: m.index ?? 0, value: fromOffset(ahead) });
  }

  const monthAlt = MONTHS.map((mo) => `${mo}[a-z]*`).join("|");
  const resolveYear = (mo: number, d: number): DateHit => {
    const candidate = Date.UTC(by, mo, d);
    return { y: candidate < Date.UTC(by, bm, bd) - 31 * DAY ? by + 1 : by, mo, d };
  };
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthAlt})\\b`, "gi"))) {
    const mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    const d = Number(m[1]);
    if (mo >= 0 && d >= 1 && d <= 31) hits.push({ index: m.index ?? 0, value: resolveYear(mo, d) });
  }
  for (const m of text.matchAll(new RegExp(`\\b(${monthAlt})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, "gi"))) {
    const mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    const d = Number(m[2]);
    if (mo >= 0 && d >= 1 && d <= 31) hits.push({ index: m.index ?? 0, value: resolveYear(mo, d) });
  }
  return hits.sort((a, b) => a.index - b.index);
}

function findRecurrence(text: string): Hit<number[]> | null {
  const day = "(?:sun|mon|tues|wednes|thurs|fri|satur)day";
  const re = new RegExp(`\\b(?:every\\s+(${day}(?:\\s*(?:,|and|&)\\s*${day})*)|on\\s+(${day}s(?:\\s*(?:,|and|&)\\s*${day}s)*))`, "i");
  const m = text.match(re);
  if (!m) return null;
  const list = (m[1] ?? m[2] ?? "").toLowerCase();
  const weekdays = WEEKDAYS.map((d, i) => (list.includes(d) ? i : -1)).filter((i) => i >= 0);
  return weekdays.length ? { index: m.index ?? 0, value: weekdays } : null;
}

const PLACE_WORDS = "Hall|Room|Lab|Laboratory|Library|Quad|Auditorium|Theatre|Theater|Building|Centre|Center|Studio|Union|Gym|Arena|Pavilion";

function findLocation(text: string): { location: string | null; online: boolean } {
  const physical = text.match(
    new RegExp(`\\b(?:in|at)\\s+(?:the\\s+)?((?:[A-Z][\\w'-]*\\s+){0,3}(?:${PLACE_WORDS})(?:\\s+[A-Z]?\\d+[A-Za-z]?|\\s+[A-Z]\\b)?(?:\\s*\\([^)]{2,40}\\))?)`),
  );
  const onlineMatch = text.match(/\b(zoom|microsoft teams|teams|google meet|online|livestream)\b/i);
  const online = Boolean(onlineMatch);
  if (physical) return { location: physical[1].trim(), online };
  if (onlineMatch) {
    const name = onlineMatch[1].toLowerCase();
    return { location: name === "online" || name === "livestream" ? "Online" : `Online (${onlineMatch[1][0].toUpperCase()}${onlineMatch[1].slice(1)})`, online };
  }
  return { location: null, online };
}

/* -------------------------------------------------------------------------- */
/*  Classification & summarisation                                            */
/* -------------------------------------------------------------------------- */

export type EmailCategory = "exam" | "deadline" | "lecture" | "event" | "booking" | "general";

const CATEGORY_RULES: [EmailCategory, RegExp][] = [
  ["exam", /\b(mid-?term|final exam|exam(?:ination)?s?|quiz|in-class test|class test)\b/i],
  ["deadline", /\b(deadline|due (?:on|by|date)|submit|submission|extended|extension|late penalt)/i],
  ["lecture", /\b(lectures?|tutorials?|seminars?|lab sessions?|timetable|class(?:es)? (?:moved|cancelled|canceled)|office hours|(?:revision|review|study|catch-up|recitation) sessions?)\b/i],
  ["event", /\b(event|open day|webinar|workshop|fair|talk|hackathon|society|meetup|ceremony|orientation|info session)\b/i],
  ["booking", /\b(reservation|reserved|booking|booked|appointment|confirmed)\b/i],
];

const GREETING = /^(dear|hi|hello|hey|good (morning|afternoon|evening))\b|^(kind regards|best|thanks|thank you|regards|cheers|sincerely)\b/i;
const ACTION = /\b(please|bring|remember|make sure|must|submit|register|rsvp|check in|arrive|don'?t forget|required|you will need|watch|prepare|read)\b/i;

function sentences(body: string): string[] {
  return body
    .replace(/\r/g, "")
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/))
    .map((s) => s.trim())
    .filter((s) => s.length > 3 && !GREETING.test(s) && !/^[-–—]+$/.test(s) && s.split(" ").length > 2);
}

const condense = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, "")}…`);

export type EmailAnalysis = {
  category: EmailCategory;
  importance: "high" | "medium" | "low";
  title: string;
  summary: string;
  actionItems: string[];
  extracted: EmailExtraction;
  cancelled: boolean;
  occurrences: Date[];
};

export function analyzeEmail(
  input: { subject: string; body: string; receivedAt: Date },
  tzOffset: number,
  now = new Date(),
): EmailAnalysis {
  const full = `${input.subject}\n${input.body}`;
  const base = toWall(input.receivedAt, tzOffset);

  const isBulk = /\b(newsletter|digest|bulletin|weekly roundup|unsubscribe)\b/i.test(full);
  const category: EmailCategory = isBulk
    ? "general"
    : (CATEGORY_RULES.find(([, re]) => re.test(input.subject))?.[0] ??
      CATEGORY_RULES.find(([, re]) => re.test(input.body))?.[0] ??
      "general");
  const cancelled = /\b(cancel+ed|postponed|called off)\b/i.test(full);

  const times = findTimes(full);
  const dates = findDates(full, base);
  const recurrence = findRecurrence(full);
  const { location, online } = findLocation(full);
  const courseMatch = full.match(/\b([A-Z]{2,4})\s?(\d{3}[A-Z]?)\b/);
  const courseCode = courseMatch ? `${courseMatch[1]} ${courseMatch[2]}` : null;

  const nearestTime = (anchor: number) =>
    times.length ? [...times].sort((a, b) => Math.abs(a.index - anchor) - Math.abs(b.index - anchor))[0].value : null;

  let startsAt: Date | null = null;
  let allDay = false;
  const occurrences: Date[] = [];
  let recurrenceOut: EmailExtraction["recurrence"] = null;

  if (recurrence) {
    const t = nearestTime(recurrence.index) ?? { hour: 9, minute: 0 };
    recurrenceOut = { weekdays: recurrence.value, hour: t.hour, minute: t.minute };
    const today = toWall(now, tzOffset);
    for (let i = 0; i < 15 && occurrences.length < 8; i += 1) {
      const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) + i * DAY);
      if (!recurrence.value.includes(day.getUTCDay())) continue;
      const at = fromWall(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), t.hour, t.minute, tzOffset);
      if (at.getTime() > now.getTime()) occurrences.push(at);
    }
    startsAt = occurrences[0] ?? null;
  } else if (dates.length) {
    const d = dates[0];
    const t = nearestTime(d.index);
    if (t) startsAt = fromWall(d.value.y, d.value.mo, d.value.d, t.hour, t.minute, tzOffset);
    else {
      allDay = category !== "deadline";
      startsAt = fromWall(d.value.y, d.value.mo, d.value.d, category === "deadline" ? 23 : 9, category === "deadline" ? 59 : 0, tzOffset);
    }
    occurrences.push(startsAt);
  }

  const lines = sentences(input.body);
  const actionItems = lines.filter((s) => ACTION.test(s)).slice(0, 3).map((s) => condense(s, 170));
  const informative =
    lines.find((s) => (findTimes(s).length || findDates(s, base).length) && s.length > 30) ?? lines[0] ?? input.subject;

  let importance: EmailAnalysis["importance"] =
    category === "exam" || category === "deadline" ? "high" : category === "general" ? "low" : "medium";
  if (cancelled && category === "lecture") importance = "high";
  if (startsAt && startsAt.getTime() - now.getTime() < 2 * DAY && importance === "medium") importance = "high";

  const title = condense(
    input.subject
      .replace(/^\s*((re|fwd?|fw|reminder|important|urgent|update)\s*:\s*)+/i, "")
      .split(/\s+[—–]\s+|\s+-\s+/)[0]
      .trim() || input.subject,
    90,
  );

  return {
    category,
    importance,
    title,
    summary: condense(informative, 220),
    actionItems,
    cancelled,
    occurrences: cancelled ? [] : occurrences,
    extracted: {
      startsAt: startsAt ? startsAt.toISOString() : null,
      endsAt: null,
      allDay,
      location,
      courseCode,
      recurrence: recurrenceOut,
      online,
    },
  };
}

/* -------------------------------------------------------------------------- */
/*  Mailbox provider                                                          */
/*  No mail account is connected (that needs Google/Microsoft OAuth           */
/*  credentials), so a realistic demo university mailbox is delivered on the  */
/*  first sync. Students can also paste/forward any real email to analyse it. */
/* -------------------------------------------------------------------------- */

type IncomingEmail = { externalId: string; fromName: string; fromAddress: string; subject: string; body: string; receivedAt: Date };

function demoMailbox(now: Date, tzOffset: number): IncomingEmail[] {
  const wallToday = toWall(now, tzOffset).getUTCDay();
  const dayName = (ahead: number) => {
    const name = WEEKDAYS[(wallToday + ahead) % 7];
    return name[0].toUpperCase() + name.slice(1);
  };
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

  return [
    {
      externalId: "demo-midterm",
      fromName: "Registrar's Office",
      fromAddress: "registrar@northgate.edu",
      subject: `Reminder: CS 301 Midterm — ${dayName(3)} 3pm, Lecture Hall B`,
      body: `Dear student,\n\nThis is a reminder that the CS 301 Database Systems midterm examination takes place on ${dayName(3)} at 3:00pm in Lecture Hall B. Please bring your student ID and two blue pens. The exam covers chapters 7–11, including relational normalisation and query planning. Arrive 15 minutes early; late entry is not permitted after 3:30pm.\n\nKind regards,\nRegistrar's Office`,
      receivedAt: ago(170),
    },
    {
      externalId: "demo-lecture-room",
      fromName: "Marcus Lee",
      fromAddress: "m.lee@northgate.edu",
      subject: "CS 210 lectures move to Room 210 from this week",
      body: `Hi all,\n\nFrom this week, CS 210 Web Engineering lectures are held every Monday and Wednesday at 10:00am in Room 210 (Engineering Building). Please bring your laptop for the live-coding segment and make sure Node 20 is installed beforehand.\n\nSee you there,\nMarcus`,
      receivedAt: ago(380),
    },
    {
      externalId: "demo-bio-cancel",
      fromName: "Prof. Ada Nwosu",
      fromAddress: "a.nwosu@northgate.edu",
      subject: "BIO 120 lecture cancelled tomorrow",
      body: `Dear class,\n\nTomorrow's BIO 120 lecture at 9:00am is cancelled due to a conference. The recorded lecture on cell-cycle checkpoints will be posted to the portal tonight. Please watch it before Friday's lab, as the lab quiz will cover it.\n\nBest,\nProf. Nwosu`,
      receivedAt: ago(95),
    },
    {
      externalId: "demo-webinar",
      fromName: "Careers Service",
      fromAddress: "careers@northgate.edu",
      subject: "Tech internship webinar — tomorrow 5pm on Zoom",
      body: `Our careers team is hosting a webinar on landing a tech internship tomorrow at 5:00pm on Zoom. We'll cover CV formatting, portfolio links and the most common interview questions. Please register by noon to receive the joining link.`,
      receivedAt: ago(40),
    },
    {
      externalId: "demo-study-room",
      fromName: "Main Library",
      fromAddress: "library@northgate.edu",
      subject: `Study room confirmed — Room 402, ${dayName(4)} 10am`,
      body: `Your reservation for Study Room 402 (Level 4, Main Library) on ${dayName(4)} at 10:00am is confirmed for 2 hours. Please check in at the front desk 10 minutes before your session or the booking will be released.`,
      receivedAt: ago(65),
    },
    {
      externalId: "demo-deadline",
      fromName: "CS 210 Coursework",
      fromAddress: "coursework@northgate.edu",
      subject: `CS 210 API contract milestone extended to ${dayName(5)}`,
      body: `Due to requests from several groups, the API contract milestone deadline has been extended to ${dayName(5)} at 5:00pm. Submit via the course portal as a single PDF. Late submissions lose 5% per day.`,
      receivedAt: ago(720),
    },
    {
      externalId: "demo-newsletter",
      fromName: "Student Union",
      fromAddress: "news@northgatesu.org",
      subject: "Campus newsletter: new café opens in the Student Union",
      body: `The new café in the Student Union is now open with a 10% student discount, plenty of plug sockets and quiet seating upstairs. Society fair sign-ups are also open on the SU website.`,
      receivedAt: ago(1500),
    },
  ];
}

/* -------------------------------------------------------------------------- */
/*  Processing pipeline                                                       */
/* -------------------------------------------------------------------------- */

const CATEGORY_LABEL: Record<EmailCategory, string> = {
  exam: "Exam",
  deadline: "Deadline",
  lecture: "Lecture",
  event: "Event",
  booking: "Booking",
  general: "Update",
};

async function processEmail(userId: string, email: Email, tzOffset: number) {
  const analysis = analyzeEmail(email, tzOffset);

  let courseId: string | null = null;
  if (analysis.extracted.courseCode) {
    const [course] = await db
      .select({ id: courses.id })
      .from(courses)
      .where(and(eq(courses.userId, userId), eq(courses.code, analysis.extracted.courseCode)))
      .limit(1);
    courseId = course?.id ?? null;
  }

  const kind = analysis.category === "general" ? "event" : analysis.category;
  const createdReminders = analysis.occurrences.length
    ? await db
        .insert(reminders)
        .values(
          analysis.occurrences.map((startsAt) => ({
            userId,
            emailId: email.id,
            courseId,
            kind,
            title: analysis.title,
            details: analysis.actionItems[0] ?? analysis.summary,
            location: analysis.extracted.location ?? "",
            startsAt,
          })),
        )
        .returning()
    : [];

  await db
    .update(emails)
    .set({
      category: analysis.category,
      importance: analysis.importance,
      summary: analysis.summary,
      actionItems: analysis.actionItems,
      extracted: analysis.extracted,
      processedAt: new Date(),
    })
    .where(eq(emails.id, email.id));

  if (analysis.importance !== "low") {
    const when = analysis.extracted.startsAt ? formatWhen(analysis.extracted.startsAt, tzOffset, analysis.extracted.allDay) : null;
    const parts = [
      analysis.cancelled ? "Cancelled" : null,
      when ? (analysis.extracted.recurrence ? `Next: ${when}` : when) : null,
      analysis.extracted.location,
      analysis.actionItems[0] ?? null,
    ].filter(Boolean);
    await pushNotifications([
      {
        userId,
        type: analysis.category === "exam" || analysis.category === "deadline" ? "deadline" : "info",
        title: `📧 ${CATEGORY_LABEL[analysis.category]}: ${analysis.title}`,
        body: parts.join(" · ") || analysis.summary,
        href: "/dashboard/email",
        dedupeKey: `email:${email.id}`,
      },
    ]);
  }

  return { emailId: email.id, category: analysis.category, reminders: createdReminders.length };
}

async function processPending(userId: string, tzOffset: number) {
  const pending = await db
    .select()
    .from(emails)
    .where(and(eq(emails.userId, userId), isNull(emails.processedAt)));
  const results = [];
  for (const email of pending) results.push(await processEmail(userId, email, tzOffset));
  return results;
}

/** Pull new mail for the user, analyse anything unprocessed, create reminders + notifications. */
export async function syncInbox(userId: string, tzOffset: number) {
  const incoming = demoMailbox(new Date(), tzOffset);
  const inserted = await db
    .insert(emails)
    .values(incoming.map((mail) => ({ userId, provider: "demo", ...mail })))
    .onConflictDoNothing({ target: [emails.userId, emails.externalId] })
    .returning({ id: emails.id });

  const results = await processPending(userId, tzOffset);
  return {
    fetched: inserted.length,
    analysed: results.length,
    remindersCreated: results.reduce((sum, r) => sum + r.reminders, 0),
  };
}

/** Analyse an email the student pasted or forwarded manually. */
export async function addManualEmail(
  userId: string,
  input: { fromAddress: string; subject: string; body: string },
  tzOffset: number,
) {
  const [email] = await db
    .insert(emails)
    .values({
      userId,
      provider: "manual",
      externalId: `manual-${crypto.randomUUID()}`,
      fromAddress: input.fromAddress || "pasted@inbox",
      fromName: "",
      subject: input.subject,
      body: input.body,
      receivedAt: new Date(),
    })
    .returning();
  return processEmail(userId, email, tzOffset);
}
