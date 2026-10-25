/**
 * Demo & test credentials — the single source of truth.
 *
 * Imported by the seed, the auth form, the landing page, the admin pages and the CLI scripts, so
 * the accounts shown in the UI can never drift from the accounts actually created in the database.
 *
 * These are public preview credentials: the passwords are deliberately trivial and appear in the
 * client bundle. That is fine for a demo, and never acceptable for real accounts — production
 * accounts must use their own strong passwords, server-side only hashes, and env-driven secrets.
 */

/** Shared password for every demo student (Avery + the seeded cohort). */
export const DEMO_PASSWORD = "studyforge";

/** The fully-worked demo student: 5 courses, 12 assignments, 4 analysed notes, generated tests. */
export const DEMO_STUDENT_EMAIL = "avery@studyforge.app";

/** Demo student cohort created by the seed (src/db/seed.ts). */
export const DEMO_STUDENT_EMAILS = [
  "maya.okafor@northgate.edu",
  "liam.hartley@northgate.edu",
  "priya.shah@northgate.edu",
  "daniel.mensah@northgate.edu",
  "sofia.rossi@northgate.edu",
  "ethan.brooks@northgate.edu",
  "aisha.bello@northgate.edu",
  "noah.kim@northgate.edu",
  "grace.liu@northgate.edu",
  "omar.haddad@northgate.edu",
  "promo-deals@tempmail.dev", // demo suspended account
  "chloe.martin@northgate.edu",
] as const;

/** All demo student addresses: the worked example plus the cohort. */
export const ALL_DEMO_STUDENT_EMAILS: string[] = [DEMO_STUDENT_EMAIL, ...DEMO_STUDENT_EMAILS];

/**
 * Platform admin account (src/lib/admin-bootstrap.ts).
 * Overridable with ADMIN_EMAIL / ADMIN_PASSWORD — those env vars win when set.
 */
export const DEMO_ADMIN_EMAIL = "admin@studyforge.app";
export const DEMO_ADMIN_PASSWORD = "StudyForge-Admin-2026";

export type DemoAccount = {
  name: string;
  email: string;
  password: string;
  role: "student" | "admin";
  tag: string;
  tagClass: string;
};

/** Accounts listed on the login page. */
export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    name: "Avery Chen",
    email: DEMO_STUDENT_EMAIL,
    password: DEMO_PASSWORD,
    role: "student",
    tag: "Student · full workspace",
    tagClass: "bg-indigo-50 text-indigo-700",
  },
  {
    name: "Maya Okafor",
    email: "maya.okafor@northgate.edu",
    password: DEMO_PASSWORD,
    role: "student",
    tag: "Student",
    tagClass: "bg-slate-100 text-slate-600",
  },
  {
    name: "Priya Shah",
    email: "priya.shah@northgate.edu",
    password: DEMO_PASSWORD,
    role: "student",
    tag: "Student",
    tagClass: "bg-slate-100 text-slate-600",
  },
  {
    name: "Sofia Rossi",
    email: "sofia.rossi@northgate.edu",
    password: DEMO_PASSWORD,
    role: "student",
    tag: "Student",
    tagClass: "bg-slate-100 text-slate-600",
  },
  {
    name: "Platform Admin",
    email: DEMO_ADMIN_EMAIL,
    password: DEMO_ADMIN_PASSWORD,
    role: "admin",
    tag: "Admin portal",
    tagClass: "bg-amber-50 text-amber-700",
  },
];

/** Credential pairs for the one-click sign-in buttons. */
export const DEMO_SIGN_IN = {
  avery: { email: DEMO_STUDENT_EMAIL, password: DEMO_PASSWORD },
  student: { email: "maya.okafor@northgate.edu", password: DEMO_PASSWORD },
  admin: { email: DEMO_ADMIN_EMAIL, password: DEMO_ADMIN_PASSWORD },
} as const;

/** Demo student accounts in the database: Avery + the cohort. */
export const DEMO_STUDENT_COUNT = ALL_DEMO_STUDENT_EMAILS.length;
