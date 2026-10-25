# Technical Requirements / Design Document — StudyForge

Companion to the [PRD](./prd.md). Describes what is actually built: architecture, stack, module
boundaries, security design, failure modes and known gaps.

## 1. Stack

| Layer | Choice | Notes |
| --- | --- | --- |
| Framework | Next.js 16.4.3, App Router, Turbopack | `src/app/**` routes; server components by default; `"use client"` islands for interactivity |
| Language | TypeScript strict | `npx next typegen` → `tsc --noEmit` both gate CI |
| Database | PostgreSQL + Drizzle ORM 0.45 (`node-postgres`) | Schema-first in `src/db/schema.ts`; `drizzle-kit push` for DDL |
| Styling | Tailwind CSS 4.1 (`@theme` in `globals.css`) | No UI kit; primitives live in `src/components/ui.tsx` |
| Icons/motion | Hand-drawn SVG set + small motion layer | No icon/font/animation dependency — nothing fetched at runtime |
| Auth | Custom: `scrypt` password hashes, DB-backed session cookies | No auth library; see §4 |
| Email/LLM providers | None | Analysis engines are local & deterministic (see §6) |

**Deliberate non-dependencies:** no ORM-generating admin, no component library, no animation
library, no font CDN (build must work offline). Keeps the bundle auditable and the supply chain short.

## 2. Request path

```mermaid
flowchart LR
  B[Browser] --> P["proxy.ts (edge)"]
  P -->|blocked| R["402/403/404/429 + security headers"]
  P -->|pass| H["Route handler / page (Node)"]
  H --> A["withUser / requireAdminPage<br/>session + role + trial"]
  A --> D["Drizzle query (bound params)"]
  D --> DB[(PostgreSQL)]
  H --> S["Engine libs<br/>study-engine · email-service · notifications"]
```

1. **`src/proxy.ts`** runs on every request: scanner/exploit blocking, header-smuggling defence,
   per-IP rate limits with escalating bans, CSRF header check for mutating API calls, body-size cap,
   security headers (CSP incl. `frame-ancestors`, HSTS, nosniff, referrer & permissions policies).
   Every rejection is recorded to the shared security log so the admin monitor can show it.
2. **Route handlers** (`src/app/api/**`) parse bodies through `readBody()` (rejects non-objects),
   validate through `src/lib/validation.ts`, and only ever touch data through Drizzle — user input
   never appears in SQL text.
3. **Pages** are server components; the dashboard and admin layouts resolve the session and enforce
   role (`admin`) and trial state before rendering; the client communicates through `src/lib/client.ts`,
   which attaches `X-Requested-With: StudyForge` on every call (the anti-forgery marker).

## 3. Module boundaries

| Module | Responsibility |
| --- | --- |
| `db/schema.ts` | Single source of truth for tables/columns/JSONB types → [backend-schema](./backend-schema.md) |
| `lib/auth.ts` | scrypt hash/verify, session create/resolve/destroy, hashed tokens |
| `lib/api.ts` | `withUser` (session + trial gate), `readBody`, `ownedCourseId` (ownership check), safe error mapping |
| `lib/validation.ts` | Field validators; `safeHref` blocks `javascript:`/`//host` links |
| `lib/security-events.ts` | Process-wide counters: rate events, bans, lockouts — readable by admin UI |
| `lib/trial.ts` | Trial rules: 30-day registered / 3-day guest, admin exemption, countdown math |
| `lib/study-engine.ts` | Summariser, question synthesiser, grader, video recommender |
| `lib/email-service.ts` | Mailbox sync (demo provider), classification, date/time/location/recurrence extraction, reminder + notification creation |
| `lib/notifications.ts` | Deduplicated notification push, deadline sync, reminder "starts soon" sync |
| `lib/admin.ts` | `requireAdminPage`, `withAdmin`, `audit()` |
| `db/seed.ts` | Idempotent demo workspace + admin bootstrap (`lib/admin-bootstrap.ts`) |
| `components/ui.tsx` | Toasts, modal (exit animation), empty/skeleton/confirm primitives |

Ownership invariant: every student-owned row carries `user_id`, and every query filters by it;
course ids supplied by clients are verified against the owner (`ownedCourseId`) before use.

## 4. Auth & session design

- Passwords: `scrypt(password, salt₁₆, 64)` stored as `salt:digest`; `timingSafeEqual` comparison;
  unknown-email requests run a dummy verify (timing parity) and count toward lockout.
- Sessions: 32-byte random token, cookie `studyforge_session` (`httpOnly`, `SameSite=Lax`, `secure`
  in production, 30 days), **stored as SHA-256 hash** so a DB dump doesn't yield usable tokens.
- Lockout: 5 failed attempts on one email → 15-minute lock (defends against IP rotation).
- Suspend: `users.status` is checked on every session resolve — suspending kills live sessions
  immediately; the error message only appears after a correct password (no account-existence leak).
- Admin role is re-read from the database on every request (no cached role in the cookie).

## 5. Security requirements (all enforced)

| Requirement | Mechanism | Where |
| --- | --- | --- |
| SQL injection | ORM parameter binding + typed validation; malformed ids rejected as 400, not 500 | every query; `validation.isUuid` |
| Request floods | Fixed-window per-IP limits: API 240/min, scripted clients 40/min, auth 10/min, pages 300/min | `proxy.ts` |
| Repeat offenders | 20 strikes in 10 min → 15 min IP ban; admin can lift | `security-events.ts` |
| Password guessing | Per-account lockout after 5 failures | `lib/auth` + `security-events` |
| CSRF | `X-Requested-With: StudyForge` required on mutating API calls (403 otherwise) + `SameSite=Lax` cookie | `proxy.ts`, `lib/client.ts` |
| Vulnerability scanners | Blocking `.php/.env/.git/wp-admin/...` paths and PHP-CGI (`%AD`) probe strings (CVE-2024-4577 class) | `proxy.ts` |
| Proxy bypass | Client-sent `x-middleware-subrequest` rejected | `proxy.ts` |
| Clickjacking / MIME / XSS | CSP with `frame-ancestors`, `nosniff`, HSTS; React auto-escaping; `safeHref` for stored links | `proxy.ts` |
| Secrets in errors | 500s log server-side and return a generic message | `lib/api.ts` |
| Session theft via DB | Hashed session tokens | `lib/auth.ts` |

## 6. Engines (deterministic, offline)

- **Summariser:** sentence segmentation → stopword-filtered tokenisation + light stemming →
  frequency/position-weighted sentence scoring → summary + key points + keyword frequencies + topics.
- **Question synthesis:** definition sentences → MCQ; keyword-bearing sentences → cloze; numeric
  facts → value MCQ; claims → true/false (with a swapped-distractor false variant); short answers
  graded on key-term coverage. Seeded RNG keeps regeneration stable per note.
- **Lesson matching:** 24 curated subject keys → curated channel search links, then topic-based
  search fallbacks (`kind: 'curated' | 'search'` on the stored resource).
- **Email analysis:** category rules (exam/deadline/lecture/event/booking), plus regex extractors for
  times (12h/24h), dates (today/tomorrow/weekday/month-day), weekday recurrence (`every Mon & Wed`),
  locations (room/hall/library patterns + online services), course codes, and importance — all applied
  in the browser's timezone (client sends `tzOffset`).

## 7. State, caching, performance

- All app pages are `force-dynamic` (no stale caches on a personalised dashboard); API responses
  send `Cache-Control: no-store`.
- Rate-limit/ban/lockout state is in-process memory on `globalThis` (coalesced, bounded — a flood
  of attacks can't become a flood of writes). **Single-instance assumption.**
- Security log coalesces repeats from the same IP/type within 15s (`×N`), capped at 400 rows.
- Client optimism: mutations update local state first, roll back on failure (assignments, courses,
  notes, reminders, admin actions); progress sliders debounce into a single save.

## 8. Failure modes & handling

| Failure | Behaviour |
| --- | --- |
| Database unreachable | Health endpoint returns `{ok:false}` (500); pages surface a generic 500 |
| Seed/admin bootstrap races | Insert conflicts are caught and treated as "already exists" |
| Email sync fails on login | Login still succeeds; error logged, inbox count zeroed |
| Engine can't produce questions | 400 with a suggestion to use richer notes; no empty quiz stored |
| Trial expires mid-session | Next API call → 402 with `trialExpired`; next page load → redirect `/trial` |
| Admin removed mid-session | Role re-read per request → non-admin gets 404 on admin routes |

## 9. Verification strategy (executed)

`npx next typegen` → `npm exec tsc -- --noEmit` → `npm run build` → platform `build_and_start`
(health check) are all run and green before each hand-off. Behavioural smoke tests were run against
the production server with a real HTTP client covering: auth (incl. lockout + suspension), every
CRUD surface, note → test → attempt, inbox sync → reminder → notification, trial start/claim/expiry/
restart, admin CRUD + broadcast + audit, and every security control (floods, probes, CSRF, ownership).

## 10. Known gaps

1. **In-memory security state** — must move to Redis (or similar) before running >1 instance.
2. **No real billing** — trial expiry is enforced but there's no checkout; restart is a demo affordance.
3. **No real mailbox provider** — `emails.provider` is `demo` or `manual`; OAuth/IMAP not wired.
4. **No automated test suite** — verification is scripted smoke tests + type/build gates; unit tests
   for `study-engine` extractors are the highest-value next addition.
5. **Audit log has no retention policy** — append-only is correct, but unbounded growth is a future concern.
