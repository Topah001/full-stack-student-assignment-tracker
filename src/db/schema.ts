import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export type NoteKeyword = { term: string; count: number };
export type VideoResource = {
  title: string;
  channel: string;
  url: string;
  topic: string;
  kind: "curated" | "search";
};

export type QuizQuestion = {
  id: string;
  type: "mcq" | "truefalse" | "short";
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
  topic: string;
  points: number;
};

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    institution: text("institution").default("").notNull(),
    program: text("program").default("").notNull(),
    accent: text("accent").default("indigo").notNull(),
    role: text("role").default("student").notNull(),
    status: text("status").default("active").notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    /** "registered" = 30-day signup trial, "guest" = 3-day no-signup trial. */
    trialKind: text("trial_kind").default("registered").notNull(),
    /** null = no trial expiry applied (pre-trial accounts, admins). */
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)],
);

/** Append-only record of every admin action. No foreign keys, so history survives account deletion. */
export const adminAuditLogs = pgTable(
  "admin_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id"),
    actorEmail: text("actor_email").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type").default("").notNull(),
    targetId: text("target_id").default("").notNull(),
    targetLabel: text("target_label").default("").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>().default({}).notNull(),
    ip: text("ip").default("").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("audit_created_idx").on(table.createdAt), index("audit_action_idx").on(table.action)],
);

export type AdminAuditLog = typeof adminAuditLogs.$inferSelect;

export const sessions = pgTable(
  "sessions",
  {
    token: text("token").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
);

export const courses = pgTable(
  "courses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code").notNull(),
    instructor: text("instructor").default("").notNull(),
    color: text("color").default("indigo").notNull(),
    credits: integer("credits").default(3).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("courses_user_idx").on(table.userId)],
);

export const assignments = pgTable(
  "assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description").default("").notNull(),
    type: text("type").default("homework").notNull(),
    status: text("status").default("todo").notNull(),
    priority: text("priority").default("medium").notNull(),
    progress: integer("progress").default(0).notNull(),
    estimatedHours: real("estimated_hours").default(2).notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }),
    grade: integer("grade"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("assignments_user_idx").on(table.userId)],
);

export const notes = pgTable(
  "notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    content: text("content").notNull(),
    summary: text("summary").default("").notNull(),
    keyPoints: jsonb("key_points").$type<string[]>().default([]).notNull(),
    keywords: jsonb("keywords").$type<NoteKeyword[]>().default([]).notNull(),
    topics: jsonb("topics").$type<string[]>().default([]).notNull(),
    resources: jsonb("resources").$type<VideoResource[]>().default([]).notNull(),
    wordCount: integer("word_count").default(0).notNull(),
    readingMinutes: integer("reading_minutes").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("notes_user_idx").on(table.userId)],
);

export const quizzes = pgTable(
  "quizzes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    noteId: uuid("note_id").references(() => notes.id, { onDelete: "cascade" }),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    difficulty: text("difficulty").default("mixed").notNull(),
    questions: jsonb("questions").$type<QuizQuestion[]>().default([]).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("quizzes_user_idx").on(table.userId)],
);

export const quizAttempts = pgTable(
  "quiz_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    quizId: uuid("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    score: integer("score").default(0).notNull(),
    total: integer("total").default(0).notNull(),
    answers: jsonb("answers").$type<Record<string, string>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("attempts_quiz_idx").on(table.quizId)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").default("info").notNull(),
    title: text("title").notNull(),
    body: text("body").default("").notNull(),
    href: text("href").default("/dashboard").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    read: boolean("read").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("notifications_dedupe_unique").on(table.dedupeKey),
    index("notifications_user_idx").on(table.userId),
  ],
);

export type EmailExtraction = {
  startsAt: string | null;
  endsAt: string | null;
  allDay: boolean;
  location: string | null;
  courseCode: string | null;
  recurrence: { weekdays: number[]; hour: number; minute: number } | null;
  online: boolean;
};

export const emails = pgTable(
  "emails",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").default("demo").notNull(),
    externalId: text("external_id").notNull(),
    fromAddress: text("from_address").notNull(),
    fromName: text("from_name").default("").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    category: text("category").default("general").notNull(),
    importance: text("importance").default("low").notNull(),
    summary: text("summary").default("").notNull(),
    actionItems: jsonb("action_items").$type<string[]>().default([]).notNull(),
    extracted: jsonb("extracted").$type<EmailExtraction | null>(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    archived: boolean("archived").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("emails_user_external_unique").on(table.userId, table.externalId),
    index("emails_user_idx").on(table.userId),
  ],
);

export const reminders = pgTable(
  "reminders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    emailId: uuid("email_id").references(() => emails.id, { onDelete: "set null" }),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    kind: text("kind").default("custom").notNull(),
    title: text("title").notNull(),
    details: text("details").default("").notNull(),
    location: text("location").default("").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    done: boolean("done").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("reminders_user_idx").on(table.userId, table.startsAt)],
);

export type Email = typeof emails.$inferSelect;
export type Reminder = typeof reminders.$inferSelect;

export type User = typeof users.$inferSelect;
export type Course = typeof courses.$inferSelect;
export type Assignment = typeof assignments.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type Quiz = typeof quizzes.$inferSelect;
export type QuizAttempt = typeof quizAttempts.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
