import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLogs, assignments, courses, notes, notifications, quizAttempts, quizzes, users } from "@/db/schema";
import { generateQuiz, recommendVideos, summarizeNote } from "@/lib/study-engine";
import { hashPassword } from "@/lib/auth";
import { ensureAdminAccount } from "@/lib/admin-bootstrap";
import { isDemoMode } from "@/lib/demo-mode";
import {
  DEMO_ADMIN_EMAIL,
  DEMO_PASSWORD,
  DEMO_STUDENT_EMAIL,
  DEMO_STUDENT_EMAILS,
} from "@/lib/demo-credentials";
import { pushNotifications, syncDeadlineNotifications } from "@/lib/notifications";
import { syncInbox } from "@/lib/email-service";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const at = (offsetMs: number) => new Date(Date.now() + offsetMs);



const NOTE_SEEDS = [
  {
    courseCode: "CS 301",
    title: "Relational Normalisation — Lecture 6",
    content: `Normalisation is the process of organising the attributes and relations of a relational database in order to reduce data redundancy and improve data integrity. The main goal of normalisation is to ensure that every non-key attribute depends on the key, the whole key, and nothing but the key. Functional dependency describes a relationship between two attributes such that the value of one attribute uniquely determines the value of another. A candidate key is a minimal set of attributes that can uniquely identify every tuple in a relation.

First normal form requires that every attribute of a relation contains only atomic values and that each row is unique. Second normal form is satisfied when a relation is in first normal form and every non-key attribute is fully functionally dependent on the entire primary key, which removes partial dependencies that appear in composite keys. Third normal form goes further and removes transitive dependencies, meaning that a non-key attribute must not depend on another non-key attribute. Boyce-Codd normal form is a stricter version of third normal form where every determinant of a functional dependency must be a candidate key.

In practice, denormalisation is sometimes deliberately introduced to avoid expensive joins in read heavy reporting systems. Decomposition of a relation into smaller relations must always be lossless, meaning the original relation can be reconstructed with a natural join. A dependency preserving decomposition keeps every functional dependency enforceable within a single relation. Anomalies such as insertion, update, and deletion anomalies are direct consequences of redundant storage. Multivalued dependencies are handled by fourth normal form, while join dependencies lead to fifth normal form.`,
  },
  {
    courseCode: "CS 210",
    title: "React Hooks in Practice",
    content: `Hooks let you use state and lifecycle features inside function components without writing a class. The useState hook returns a stateful value and a setter function, and React preserves that value between renders. When you call the setter, React schedules a re-render with the updated value. The useEffect hook runs a function after the component has been painted, which makes it the right place for subscriptions, timers, and data fetching. Returning a cleanup function from useEffect prevents memory leaks when the component unmounts.

The dependency array controls when an effect re-runs. An empty dependency array means the effect runs once after mount, while omitting the array means it runs after every single render. useRef returns a mutable object whose current property survives re-renders without triggering a new render, so it is ideal for storing timer identifiers or DOM nodes. useMemo caches the result of an expensive computation between renders, and useCallback caches a function identity so that child components that depend on it do not re-render unnecessarily.

Custom hooks are ordinary functions whose names begin with use and which may call other hooks, allowing reusable stateful logic to be shared across components. Rules of hooks require that hooks are called at the top level of a component and in the same order on every render. React 18 introduced useSyncExternalStore for subscribing to external stores and useTransition for marking non urgent updates. Optimistic UI updates write the expected result into local state immediately and roll it back if the server request fails.`,
  },
  {
    courseCode: "MATH 152",
    title: "Integration Techniques — Week 9",
    content: `Integration by parts is derived from the product rule for differentiation and states that the integral of u dv equals u times v minus the integral of v du. Choosing u with the LIATE priority, which stands for logarithmic, inverse trigonometric, algebraic, trigonometric, and exponential, usually makes the resulting integral simpler. Trigonometric substitution replaces a radical expression with a trigonometric function, for example using x equals a sine theta when the radical has the form a squared minus x squared.

Partial fraction decomposition breaks a rational function into a sum of simpler fractions, which can each be integrated directly, but it requires the degree of the numerator to be strictly less than the degree of the denominator. Improper integrals have infinite limits of integration or discontinuous integrands and are evaluated as limits of proper integrals. The substitution rule, sometimes called u substitution, is the inverse of the chain rule and is often the first technique to attempt.

The average value of a continuous function on an interval equals one over the length of the interval multiplied by the integral of the function over that interval. The second fundamental theorem of calculus states that the derivative of an accumulation function equals the integrand evaluated at the upper limit. Approximately 70 percent of exam questions in this module combine at least two techniques, so always attempt a substitution before committing to integration by parts. Numerical methods such as Simpson's rule approximate a definite integral when no closed form exists.`,
  },
  {
    courseCode: "BIO 120",
    title: "The Cell Cycle & Mitosis",
    content: `The cell cycle is the ordered sequence of events that leads a cell to duplicate its DNA and divide into two daughter cells. Interphase occupies roughly 90 percent of the cycle and contains the G1, S, and G2 phases. During the S phase DNA replication produces two identical sister chromatids joined at the centromere. Checkpoints at the G1 and G2 boundaries verify cell size, nutrient availability, and DNA integrity before allowing progression.

Mitosis is divided into prophase, prometaphase, metaphase, anaphase, and telophase. In prophase chromatin condenses into visible chromosomes and the mitotic spindle begins to form. During metaphase the chromosomes align along the metaphase plate at the cell equator, and the spindle checkpoint ensures every kinetochore is attached to microtubules. Anaphase separates the sister chromatids toward opposite poles, and telophase re-forms the nuclear envelope around each set of chromosomes. Cytokinesis divides the cytoplasm, forming a cleavage furrow in animal cells and a cell plate in plant cells.

Meiosis differs from mitosis because it includes two sequential divisions and produces four haploid gametes. Crossing over during prophase I increases genetic variation by recombining homologous chromosomes. Cyclins and cyclin dependent kinases regulate transitions between phases, and uncontrolled activation of these pathways is a hallmark of cancer. Apoptosis removes damaged cells that would otherwise divide without regulation.`,
  },
];

async function seedDemoUser() {
  const [user] = await db
    .insert(users)
    .values({
      email: DEMO_STUDENT_EMAIL,
      name: "Avery Chen",
      passwordHash: hashPassword(DEMO_PASSWORD),
      institution: "Northgate University",
      program: "BSc Computer Science · Year 3",
      accent: "indigo",
      trialKind: "registered",
      trialEndsAt: at(21 * DAY),
    })
    .returning();

  const courseRows = await db
    .insert(courses)
    .values([
      { userId: user.id, name: "Database Systems", code: "CS 301", instructor: "Dr. Priya Raman", color: "violet", credits: 4 },
      { userId: user.id, name: "Web Engineering", code: "CS 210", instructor: "Marcus Lee", color: "sky", credits: 3 },
      { userId: user.id, name: "Calculus II", code: "MATH 152", instructor: "Dr. Helen Cho", color: "amber", credits: 4 },
      { userId: user.id, name: "Cell Biology", code: "BIO 120", instructor: "Prof. Ada Nwosu", color: "emerald", credits: 3 },
      { userId: user.id, name: "Probability & Statistics", code: "STAT 200", instructor: "Dr. Ian Fletcher", color: "rose", credits: 3 },
    ])
    .returning();

  const byCode = new Map(courseRows.map((c) => [c.code, c.id]));

  await db.insert(assignments).values([
    { userId: user.id, courseId: byCode.get("CS 301"), title: "Normalisation problem set 3", description: "Decompose the hospital schema into 3NF and BCNF, proving lossless join for each step.", type: "problem-set", status: "in_progress", priority: "high", progress: 65, estimatedHours: 4, dueAt: at(26 * HOUR) },
    { userId: user.id, courseId: byCode.get("CS 301"), title: "ER diagram for the library system", description: "Model entities, weak entities and relationships for the group library case study.", type: "project", status: "in_progress", priority: "medium", progress: 40, estimatedHours: 5, dueAt: at(4 * DAY) },
    { userId: user.id, courseId: byCode.get("CS 210"), title: "Build a React dashboard with hooks", description: "Implement optimistic updates and a custom useResource hook. No external state library.", type: "project", status: "todo", priority: "high", progress: 15, estimatedHours: 8, dueAt: at(2 * DAY + 5 * HOUR) },
    { userId: user.id, courseId: byCode.get("CS 210"), title: "Accessibility audit report", description: "Run Lighthouse + manual keyboard testing on the course portal and write up fixes.", type: "report", status: "todo", priority: "medium", progress: 0, estimatedHours: 3, dueAt: at(9 * DAY) },
    { userId: user.id, courseId: byCode.get("MATH 152"), title: "Integration techniques worksheet", description: "20 problems mixing integration by parts, trig substitution and partial fractions.", type: "homework", status: "in_progress", priority: "high", progress: 55, estimatedHours: 6, dueAt: at(14 * HOUR) },
    { userId: user.id, courseId: byCode.get("MATH 152"), title: "Midterm 2 revision notes", description: "Condense weeks 7-10 into a two page formula sheet.", type: "reading", status: "todo", priority: "medium", progress: 20, estimatedHours: 2, dueAt: at(6 * DAY) },
    { userId: user.id, courseId: byCode.get("BIO 120"), title: "Mitosis lab write-up", description: "Annotate onion root tip slides and quantify cells per phase across three fields.", type: "lab", status: "submitted", priority: "medium", progress: 100, estimatedHours: 4, dueAt: at(-2 * DAY), completedAt: at(-1 * DAY) },
    { userId: user.id, courseId: byCode.get("BIO 120"), title: "Cell cycle regulation essay", description: "1200 words on cyclin-CDK control and why checkpoint failure leads to tumorigenesis.", type: "essay", status: "in_progress", priority: "high", progress: 75, estimatedHours: 5, dueAt: at(1 * DAY + 3 * HOUR) },
    { userId: user.id, courseId: byCode.get("STAT 200"), title: "Problem set 5 — distributions", description: "Binomial, Poisson and normal approximations with R verification.", type: "problem-set", status: "todo", priority: "low", progress: 0, estimatedHours: 3, dueAt: at(11 * DAY) },
    { userId: user.id, courseId: byCode.get("STAT 200"), title: "Quiz 4: hypothesis testing", description: "Online quiz, two attempts allowed, best score counts.", type: "quiz", status: "graded", priority: "low", progress: 100, estimatedHours: 1, dueAt: at(-6 * DAY), grade: 88, completedAt: at(-6 * DAY) },
    { userId: user.id, courseId: byCode.get("CS 301"), title: "Indexing & query plans reading", description: "Read chapter 11 and summarise B+ tree vs hash indexing trade-offs.", type: "reading", status: "completed", priority: "low", progress: 100, estimatedHours: 2, dueAt: at(-3 * DAY), completedAt: at(-3 * DAY) },
    { userId: user.id, courseId: byCode.get("CS 210"), title: "Group project: API contract", description: "Agree on REST endpoints and shared TypeScript types with the backend team.", type: "project", status: "graded", priority: "medium", progress: 100, estimatedHours: 2, dueAt: at(-8 * DAY), grade: 94, completedAt: at(-9 * DAY) },
  ]);

  for (const seed of NOTE_SEEDS) {
    const summary = summarizeNote(seed.content);
    const topics = summary.topics.length ? summary.topics : [seed.title];
    const [note] = await db
      .insert(notes)
      .values({
        userId: user.id,
        courseId: byCode.get(seed.courseCode),
        title: seed.title,
        content: seed.content,
        summary: summary.summary,
        keyPoints: summary.keyPoints,
        keywords: summary.keywords,
        topics,
        resources: recommendVideos(topics, summary.keywords.map((k) => k.term)),
        wordCount: summary.wordCount,
        readingMinutes: summary.readingMinutes,
      })
      .returning();

    const questions = generateQuiz(seed.title, seed.content, { count: 6, difficulty: "mixed" });
    const [quiz] = await db
      .insert(quizzes)
      .values({
        userId: user.id,
        noteId: note.id,
        courseId: note.courseId,
        title: `${seed.title} — auto test`,
        difficulty: "mixed",
        questions,
      })
      .returning();

    if (seed.courseCode === "BIO 120") {
      await db.insert(quizAttempts).values([
        { quizId: quiz.id, userId: user.id, score: 5, total: questions.length, answers: {}, createdAt: at(-5 * DAY) },
        { quizId: quiz.id, userId: user.id, score: 6, total: questions.length, answers: {}, createdAt: at(-1 * DAY) },
      ]);
    }
  }

  await syncInbox(user.id, 0);
  await syncDeadlineNotifications(user.id);
  await pushNotifications([
    { userId: user.id, type: "quiz", title: "Cell biology recall test ready", body: "Your notes on the cell cycle were turned into a 6 question practice test.", href: "/dashboard/tests", dedupeKey: "seed:quiz:bio" },
    { userId: user.id, type: "note", title: "4 sets of notes summarised", body: "Summaries, key points and lesson links are ready across your modules.", href: "/dashboard/notes", dedupeKey: "seed:notes" },
  ]);

  return user;
}

/* -------------------------------------------------------------------------- */
/*  Admin-portal demo data: a believable student cohort and some history     */
/* -------------------------------------------------------------------------- */

/**
 * Demo student profiles. The addresses are NOT repeated here — they come from
 * DEMO_STUDENT_EMAILS in src/lib/demo-credentials.ts, so profiles and sign-in credentials can
 * never drift apart. Entry i below pairs with DEMO_STUDENT_EMAILS[i] (guarded below).
 */
const COHORT: {
  name: string;
  program: string;
  joined: number;
  seen: number | null;
  work: number;
  notes: number;
  suspended?: boolean;
}[] = [
  { name: "Maya Okafor", program: "BSc Biology · Year 2", joined: 13, seen: 0.1, work: 7, notes: 3 },
  { name: "Liam Hartley", program: "BEng Mechanical · Year 1", joined: 12, seen: 1.5, work: 4, notes: 1 },
  { name: "Priya Shah", program: "BSc Computer Science · Year 3", joined: 11, seen: 0.3, work: 9, notes: 4 },
  { name: "Daniel Mensah", program: "BA Economics · Year 2", joined: 10, seen: 3, work: 5, notes: 2 },
  { name: "Sofia Rossi", program: "BSc Psychology · Year 1", joined: 9, seen: 0.05, work: 6, notes: 2 },
  { name: "Ethan Brooks", program: "BSc Mathematics · Year 2", joined: 8, seen: 6, work: 3, notes: 0 },
  { name: "Aisha Bello", program: "BSc Nursing · Year 3", joined: 6, seen: 0.8, work: 8, notes: 3 },
  { name: "Noah Kim", program: "BSc Data Science · Year 1", joined: 5, seen: 0.2, work: 4, notes: 1 },
  { name: "Grace Liu", program: "LLB Law · Year 2", joined: 4, seen: null, work: 0, notes: 0 },
  { name: "Omar Haddad", program: "BEng Electrical · Year 3", joined: 3, seen: 1, work: 5, notes: 2 },
  { name: "Free Crypto Deals", program: "", joined: 2, seen: 2, work: 0, notes: 0, suspended: true },
  { name: "Chloe Martin", program: "BA English · Year 1", joined: 1, seen: 0.4, work: 2, notes: 1 },
];

const TASKS = ["Lab report draft", "Problem set", "Reading summary", "Group project milestone", "Essay outline", "Revision quiz", "Case study analysis", "Presentation slides", "Lecture recap"];
const PIPELINE = ["graded", "submitted", "in_progress", "todo"] as const;

async function seedAdminDemoData(admin: { id: string; email: string }) {
  const [demo] = await db.select({ id: users.id }).from(users).where(eq(users.email, DEMO_STUDENT_EMAIL)).limit(1);
  if (!demo) return; // only in demo workspaces

  if (COHORT.length !== DEMO_STUDENT_EMAILS.length) {
    throw new Error(
      `Demo cohort has ${COHORT.length} profiles but DEMO_STUDENT_EMAILS has ${DEMO_STUDENT_EMAILS.length}. ` +
        "Both live in the seed and src/lib/demo-credentials.ts — keep them aligned.",
    );
  }

  const cohortIds: { id: string; email: string; suspended: boolean }[] = [];
  for (const [i, person] of COHORT.entries()) {
    const email = DEMO_STUDENT_EMAILS[i];
    const [row] = await db
      .insert(users)
      .values({
        email,
        name: person.name,
        passwordHash: hashPassword(DEMO_PASSWORD),
        institution: "Northgate University",
        program: person.program,
        status: person.suspended ? "suspended" : "active",
        createdAt: at(-person.joined * DAY - i * HOUR),
        lastLoginAt: person.seen === null ? null : at(-person.seen * DAY),
        // Spread trials across the window: some brand new, one close to expiry.
        trialKind: "registered",
        trialEndsAt: at((i === 11 ? 2 : 4 + ((i * 5) % 25)) * DAY),
      })
      .onConflictDoNothing()
      .returning({ id: users.id, email: users.email });
    if (!row) continue;
    cohortIds.push({ id: row.id, email: row.email, suspended: Boolean(person.suspended) });

    if (person.work) {
      await db.insert(assignments).values(
        Array.from({ length: person.work }, (_, j) => {
          const status = PIPELINE[(i + j) % PIPELINE.length];
          const done = status === "graded" || status === "submitted";
          return {
            userId: row.id,
            title: `${TASKS[(i + j) % TASKS.length]} ${j + 1}`,
            type: "homework",
            status,
            priority: (["low", "medium", "high"] as const)[(i + j) % 3],
            progress: done ? 100 : ((i * 13 + j * 29) % 9) * 10,
            dueAt: at(((j % 5) - 2) * DAY + i * HOUR),
            grade: status === "graded" ? 62 + ((i * 7 + j * 11) % 36) : null,
            completedAt: done ? at(-((j % 3) + 1) * DAY) : null,
          };
        }),
      );
    }
    if (person.notes) {
      await db.insert(notes).values(
        Array.from({ length: person.notes }, (_, j) => ({
          userId: row.id,
          title: `${TASKS[(i + j + 2) % TASKS.length]} notes`,
          content: "Demo note content for the admin portal cohort.",
          wordCount: 280 + ((i * 37 + j * 53) % 900),
          readingMinutes: 2 + (j % 4),
        })),
      );
    }
  }

  const promo = cohortIds.find((c) => c.suspended);
  if (promo) {
    await db.insert(adminAuditLogs).values({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "user.suspend",
      targetType: "user",
      targetId: promo.id,
      targetLabel: promo.email,
      details: { reason: "Spam sign-up advertising crypto giveaways in profile and notes", sessionsEnded: 1 },
      ip: "203.0.113.24",
      createdAt: at(-36 * HOUR),
    });
  }

  const recipients = [demo.id, ...cohortIds.filter((c) => !c.suspended).map((c) => c.id)];
  const broadcast = {
    title: "Exam season: library open 24/7 from Monday",
    body: "The Main Library switches to 24-hour opening for the exam period. Quiet study rooms can be booked up to 3 days ahead.",
  };
  await db
    .insert(notifications)
    .values(
      recipients.map((userId) => ({
        userId,
        type: "info",
        title: `📣 ${broadcast.title}`,
        body: broadcast.body,
        href: "/dashboard",
        dedupeKey: `broadcast:seed-library:${userId}`,
        createdAt: at(-3 * DAY),
        read: userId !== demo.id,
      })),
    )
    .onConflictDoNothing();
  await db.insert(adminAuditLogs).values({
    actorId: admin.id,
    actorEmail: admin.email,
    action: "broadcast.send",
    targetType: "broadcast",
    targetId: "seed-library",
    targetLabel: broadcast.title,
    details: { audience: "students", recipients: recipients.length, body: broadcast.body, href: "/dashboard" },
    ip: "203.0.113.24",
    createdAt: at(-3 * DAY),
  });

  console.log(`[seed] admin demo cohort created (${cohortIds.length} students)`);
}

let seedPromise: Promise<void> | null = null;

/**
 * Idempotent. Creates the admin account when none exists. Demo accounts (public passwords) are only
 * created in demo mode, so a production database never gets them.
 */
export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const demo = isDemoMode();
      if (demo) {
        const existing = await db.select({ count: sql<number>`count(*)::int` }).from(users);
        if ((existing[0]?.count ?? 0) === 0) {
          await seedDemoUser();
          console.log("[seed] demo workspace created");
        }
      }
      const admin = await ensureAdminAccount();
      if (admin && demo) await seedAdminDemoData(admin);
    } catch (error) {
      console.error("[seed] failed", error);
      seedPromise = null;
    }
  })();
  return seedPromise;
}

export async function resetDemoData(): Promise<void> {
  await db.delete(users);
  await seedDemoUser();
}
