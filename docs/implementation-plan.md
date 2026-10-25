# Implementation plan — StudyForge

What was built, in what order, what's left, and how it's all verified. Use with
[PRD](./prd.md) · [TRD](./trd.md) · [app flow](./app-flow.md).

## Phase status

| # | Phase | Status |
| --- | --- | --- |
| 0 | Foundation: stack, theme, database wiring | ✅ shipped |
| 1 | Auth: sessions, roles, guards | ✅ shipped |
| 2 | Core CRUD: courses, assignments | ✅ shipped |
| 3 | Note intelligence: summariser, tests, grading, lessons | ✅ shipped |
| 4 | Dashboard, notifications, optimistic UI | ✅ shipped |
| 5 | Inbox analysis → reminders | ✅ shipped |
| 6 | Security hardening | ✅ shipped |
| 7 | Admin portal | ✅ shipped |
| 8 | Trials (30d registered / 3d guest) | ✅ shipped |
| 9 | Design pass: icon system, motion, de-template | ✅ shipped |
| 10 | Real billing + mailbox provider + test suite | ⬜ next |

## What each phase delivered

**0 · Foundation** — Next.js App Router + strict TS + Drizzle + Postgres + Tailwind v4 `@theme`;
`.env` connection; health endpoint; shell scaffolding.

**1 · Auth** — `scrypt` hashing, DB sessions with SHA-256-hashed tokens, cookie flags, login /
register / logout / me routes, `getSessionUser` on every request, `requireAdminPage`/`withUser`
guards, generic 500s (no stack leaks).

**2 · Core CRUD** — courses + assignments with validation, ownership checks, status pipeline,
filters/search, optimistic create/edit/delete with rollback, two-step destructive confirms.

**3 · Note intelligence** (`lib/study-engine.ts`) — extractive summariser (sentence scoring),
key points, concept frequencies, topics; question synthesis (definition / cloze / true-false /
numeric / short-answer) with seeded RNG; server-side grading with explanations; YouTube matching
(24 curated subjects + search fallback); note detail workspace; test runner with results.

**4 · Dashboard & notifications** — overview (stats, next-up, workload, activity feed), inline
optimistic progress, deduplicated notification engine (milestones, submissions, grades, quiz scores,
deadlines), bell with unread count and read-all.

**5 · Inbox → reminders** — email sync (demo provider), classification, date/time/recurrence/location/
course extraction with browser timezone, reminder notebook (grouped by day, tick/done/delete/add),
"starts in" notifications, paste-analyse path for real mail.

**6 · Security** (`proxy.ts`, `lib/security-events.ts`, `lib/validation.ts`) — per-IP rate limits,
bans, account lockout, CSRF header, exploit-probe + header-smuggling blocking, full security header
set, size caps, ownership guards, dependency upgrades (`next` → 16.4.3 for proxy-bypass CVEs),
shared event log feeding the admin monitor.

**7 · Admin portal** — overview metrics + sign-up chart, users management (roles, suspend with
session kill, force sign-out, unlock, typed-confirm delete), live security monitor (lift ban /
unlock / clear), announcements with audience + confirmation + history, append-only audit log with
filters; last-admin protection; 404 for non-admins.

**8 · Trials** — schema (`trial_kind`, `trial_ends_at`), `lib/trial.ts` rules, 402 API gate +
dashboard redirect, guest trial creation (`POST /api/trial`), registration *claims* guest
workspaces, `/trial` page (visitor / active / expired), header countdown chip, admin exemption.

**9 · Design pass** — hand-drawn SVG icon set (emoji eliminated from UI *and* notification titles),
motion layer (reveal-on-scroll, count-ups, page transitions, nav accent, bell pop, toast/modal
exit animations, reduced-motion support), numbers-first stat cards, solid buttons, hover/press
micro-interactions.

## File map

```
src/
├── app/
│   ├── page.tsx                     # landing
│   ├── login|register/page.tsx      # auth screens
│   ├── trial/page.tsx               # trial status / offers / expiry
│   ├── dashboard/                   # layout (trial gate + shell) + 7 feature pages + note/test detail
│   ├── admin/                       # layout (role gate + admin shell) + 5 pages
│   └── api/                         # auth · assignments · courses · notes · quizzes(+attempts)
│                                    # notifications · email(+sync) · reminders · trial · admin · health
├── components/                      # shells, ui primitives, icons, motion, per-feature clients
├── db/                              # schema.ts (11 tables) · seed.ts (idempotent demo data)
├── lib/                             # auth · api · validation · security-events · trial · admin
│                                    # study-engine · email-service · notifications · format · types
└── app/globals.css                  # tokens + component classes + motion layer
src/proxy.ts                         # edge security middleware
scripts/                             # seed.ts · demo-passwords.ts (tsx)
docs/                                # this documentation set
```

## Runbook

```bash
npm install
npx drizzle-kit push --force     # schema → DATABASE_URL
npx tsx scripts/seed.ts          # optional (also runs on first request)
npm run dev                      # development
npm run build && npm run start   # production
```

Quality gates (run before every hand-off):

```bash
npx next typegen && npm exec tsc -- --noEmit && npm run build
# then platform build_and_start (boots DB, builds, starts, hits /api/health)
```

## Verification checklist (all executed for v1)

- [x] Typegen + strict TypeScript + production build green
- [x] Health endpoint 200; all student pages 200 signed in; `/admin` 404 for students
- [x] Auth: register, login, wrong password, lockout after 5, suspension kills sessions
- [x] Assignments/courses/notes/reminders: create, update, delete, malformed id → 400 (not 500)
- [x] Notes → summary/key points/keywords; generate test → attempt → grading → notifications
- [x] Inbox sync on login → reminders (incl. recurring) → "starts in" notifications
- [x] Trial: guest start, register claim (data preserved), expiry (307 + 402), restart, admin exempt
- [x] Admin: promote/demote/suspend/unlock/delete (+ confirm), broadcast, audit rows, ban lift
- [x] Security: flood 429s, probes 404, missing CSRF header 403, cross-account course id rejected
- [x] Design: rendered pages scanned → zero emoji; motion/CSS tokens present in served bundle

## Next phase (P1) — recommended order

| Item | Approach | Rough effort |
| --- | --- | --- |
| Automated tests | Vitest: unit tests for `study-engine` extractors & grading (highest regression value), `e2e` via Playwright for auth + trial + CRUD flows | M |
| Real mailbox | Google/Microsoft OAuth app + `/api/email/connect`; map provider → `emails` rows; `provider` column already exists. Requires console credentials | M |
| Billing | Stripe Checkout + `status=active` after payment; replace demo restart with a customer portal | M |
| LLM summarisation | Optional provider behind `summarizeNote`/`generateQuiz` (server-side key), deterministic engine stays as fallback | S |
| Multi-instance security state | Move rate/ban/lockout/log maps to Redis with same interface | S |
| File uploads | PDF/DOCX ingest (text extraction) into the existing analysis pipeline | M |
| Cleanup jobs | Prune expired sessions, old security events, and stale guest trials (>7 days) | S |

## Risks / watch-outs

- Demo credentials are intentionally visible in a preview build — remove before a real launch.
- Rate-limit state assumes one instance (documented in TRD §7).
- Audit log is append-only and unbounded — add retention/archival with the billing phase.
- Notification copy and seed data must stay emoji-free to match the icon policy.
