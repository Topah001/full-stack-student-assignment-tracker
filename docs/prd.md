# Product Requirements Document — StudyForge

**Status:** shipped (v1, demo deployment) · **Owner:** product/engineering · **Last updated:** this revision

## 1. Problem

University students run their workload across disconnected tools: a portal for deadlines, a
doc app for lecture notes, ad-hoc quizzes, and bookmarks for videos — and still miss work.
The three failure modes we target:

1. **Deadline blindness.** Deadlines live in PDFs and portal tabs, so urgency is invisible until it's late.
2. **Passive notes.** Notes get written once and never re-read; retention is poor and there's no way to test yourself against your own material.
3. **Scattered admin.** Nobody tracks who's managing what — students can't see their standing, and there's no oversight surface for the people running the platform.

## 2. Goals

| # | Goal | Measure |
| --- | --- | --- |
| G1 | Every deadline has a visible state and owner | 100% of created assignments have status + due date |
| G2 | Notes become active study material | ≥ 60% of uploaded note sets have ≥ 1 generated test taken |
| G3 | Students know their position at a glance | Overview answers "what's next / how much is left / am I on track" in < 3s |
| G4 | Platform is operable and defensible | Admin can manage accounts and see blocked attacks in real time |
| G5 | Zero-trust defaults | No user input reaches SQL as text; every state change is rate-limited and attributed |

## 3. Personas

| Persona | Situation | Needs |
| --- | --- | --- |
| **Student (primary)** — e.g. Avery, 3rd-year CS | 5 modules, ~12 tracked tasks, notes in a doc, no testing routine | See what's due, move work forward, summarise notes, practise, get nudged |
| **Prospective visitor** | Not ready to sign up | Try the product with no commitment → 3-day guest trial, nothing lost if they later register |
| **Administrator** | Runs the platform | Manage accounts/roles, force sign-outs, broadcast announcements, watch abuse |

## 4. User stories & acceptance

**P0 — must ship**

- **Signup/login** → register with email + password (≥8 chars, letter + digit), login, logout, session survives reload; invalid input produces a field-level message, never a stack trace.
- **Trial** → new registrations get a 30-day trial; unregistered visitors get a 3-day guest trial with a working workspace; registering *claims* the guest workspace (data preserved, clock resets to 30 days); expiry blocks the dashboard (redirect) and APIs (402).
- **Assignment CRUD** → create/edit/delete with course, type, priority, due date, estimated hours, progress and grade; status pipeline todo → in progress → submitted → graded; filters by status/course/text.
- **Courses CRUD** → create/edit/delete modules with code, instructor, colour, credits; assignment counts per module.
- **Note upload & analysis** → paste ≥120 characters of notes and receive a summary, ranked key points, concept frequency chart, topics, reading time, and matched YouTube lessons. Notes are editable; editing re-analyses.
- **Test generation & grading** → generate 3–12 questions from a chosen note at three difficulty mixes; answer in a one-question-at-a-time runner; server-side grading with explanations; attempts recorded and best score shown.
- **Inbox → reminders** → on sign-in, read mail, classify (exam/deadline/lecture/event/booking/general), extract date/time/recurring schedule/location/course, create reminders, notify with the details that matter; paste any real email for the same analysis; reminders CRUD + "starts in" notifications.
- **Notifications** → milestone alerts (25/50/75/100%), submission/grade events, quiz scores, deadline proximity; bell with unread count; mark-all-read.
- **Admin portal** → five screens (overview, users, security monitor, announcements, audit log); promote/demote, suspend (ends sessions), force sign-out, unlock, delete (typed-email confirm); live security event feed with ban lift/unlock; broadcast notifications; append-only audit trail.
- **Security** → per-IP rate limits, account lockout, CSRF header on state-changing calls, exploit-probe blocking, standard security headers, session tokens stored hashed, parameterized SQL throughout.
- **Demo data** → seeds a believable workspace so the product feels alive on first load.

**P1 — later (explicitly not built)**

- Real billing/subscriptions and payment collection.
- Real mailbox connection (Google/Microsoft OAuth or IMAP) — the analysis pipeline is provider-agnostic behind `src/lib/email-service.ts`.
- LLM-based summarisation/generation (current engine is deterministic extractive NLP; an LLM would slot into `summarizeNote` / `generateQuiz`).
- File upload (PDF/DOCX) instead of pasted text; calendar (.ics) export; classmate sharing/collaboration.

## 5. Non-goals

- Not a learning-management system: no instructor grading workflows, no submissions of files.
- Not multi-tenant institutions (institution/programme are profile text only).
- Not a notifications *delivery* platform: everything is in-app; no email/SMS push.

## 6. Success metrics

- **Activation:** % of signups that reach ≥ 1 assignment + ≥ 1 note within a session.
- **Loop completion:** note → test taken; assignment → submitted.
- **Recall:** average best score per test (shown on the dashboard as "recall score").
- **Trust signals:** blocked-request rate, lockouts, ban lift false-positives (admin security monitor).
- **Trial conversion surface:** guest trials that later register (workspace claimed).

## 7. Constraints & risks

| Risk | Mitigation |
| --- | --- |
| Demo credentials visible in the client | Accepted for a preview build; documented in the module that holds them; never used for real accounts |
| Rate-limit state is in-process (single instance) | Documented; move to Redis when scaling horizontally |
| Deterministic NLP can misfire (e.g. odd date extraction) | Every extracted reminder is visible/editable in the notebook; paste-analyse path lets users re-run |
| Inbox is simulated, not a real provider | Analysis is provider-agnostic; `emails.provider` column already distinguishes sources |
| Expiry without billing would trap users in a demo | "Restart demo trial" is explicit about being a preview affordance |
