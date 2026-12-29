# App flow — StudyForge

Screens, routes, state machines and the journeys through them. Companion to the
[PRD](./prd.md) and [UX/UI brief](./ux-ui-brief.md).

## 1. Route map

| Route | Audience | Role gate | Notes |
| --- | --- | --- | --- |
| `/` | public | — | Landing; redirects to `/dashboard` when signed in |
| `/login`, `/register` | public | — | Redirect away when signed in |
| `/trial` | public | — | Visitor offers, active countdown, or expiry state |
| `/dashboard` | student | active session + trial | Overview |
| `/dashboard/assignments` | student | " | Filters, create/edit/delete, inline progress |
| `/dashboard/courses` | student | " | Module CRUD |
| `/dashboard/notes` | student | " | Upload/analyse, list |
| `/dashboard/notes/[id]` | student | " | Summary · key points · concepts · lessons · source |
| `/dashboard/tests` | student | " | Generate + test bank + performance |
| `/dashboard/tests/[id]` | student | " | Question runner → results |
| `/dashboard/resources` | student | " | YouTube lessons grouped by topic |
| `/dashboard/email` | student | " | Inbox analysis + reminder notebook |
| `/dashboard/settings` | student | " | Profile, change password |
| `/forgot`, `/reset` | anyone | – | Emailed link to choose a new password (30 minutes, single use) |
| `/admin/password` | admin | 404 for others | Change your own password |
| `/admin`, `/admin/users`, `/admin/security`, `/admin/broadcast`, `/admin/audit` | admin | `role=admin` (404 otherwise) | Admin portal |
| `/api/**` | mixed | `withUser` / `withAdmin` | 401 anonymous · 404 forbidden · 402 trial expired |

## 2. Student journey (happy path)

```mermaid
flowchart TD
  L[Landing /login] -->|register 30d trial| D[Dashboard · Overview]
  L -->|guest: start 3-day trial| G[Guest workspace] --> D
  D --> A["Assignments<br/>create → start → progress → submit → grade"]
  D --> N["Notes<br/>paste → analyse"]
  N -->|summary + key points + concepts| N
  N -->|generate test| T[Test runner → graded result]
  T -->|score + explanations| NTF[Notifications]
  N -->|lesson links| Y[YouTube]
  E[Inbox: emails read on sign-in] --> R[Reminder notebook] --> NTF
  A -->|milestones / deadlines| NTF
  NTF --> D
```

Core loop: **capture → understand → test → review**, with notifications closing the loop.

## 3. Guest trial → registration (workspace claim)

```mermaid
flowchart TD
  V[Visitor] -->|POST /api/trial| G["Guest user<br/>trial_kind=guest · 3 days<br/>starter workspace created"]
  G --> U[Uses the full app]
  U -->|signs up| C{Register}
  C -->|"existing guest session"| K["Claim: same row gets email + password<br/>trial resets to 30 days<br/>all data preserved"]
  C -->|"no guest session"| N[New user · 30-day trial]
  K --> D[Dashboard · chip shows Trial · 30d left]
  N --> D
  G -->|3 days pass| X[Expired: /trial] -->|register CTA| C
```

## 4. State machines

### Assignment status

```mermaid
stateDiagram-v2
  [*] --> todo: created
  todo --> in_progress: Start / progress > 0
  in_progress --> submitted: Submit (progress forced to 100)
  submitted --> graded: Grade (grade recorded)
  in_progress --> todo: progress set to 0
  graded --> [*]
  submitted --> in_progress: reopened
```

`progress` is independent 0–100 while `todo/in_progress`, forced to 100 on `submitted|graded`.
Every transition can emit a notification (started / submitted / graded / 25·50·75·100% milestone).

### Trial

```mermaid
stateDiagram-v2
  [*] --> Guest3d: visitor starts trial
  [*] --> Registered30d: register
  Registered30d --> Active: within window
  Guest3d --> Active: register (claim)
  Active --> Soon: ≤ 3 days left (amber chip)
  Soon --> Active: restart demo trial
  Active --> Expired: window ends
  Expired --> Active: register (guest) / restart (registered)
  Expired --> Blocked: dashboard 307 → /trial · API 402
  note right of Active: admin role exempt · trial_ends_at NULL = unbounded
```

### Notification lifecycle

`events (deadline · milestone · submission · grade · quiz · reminder · email)` → `pushNotifications`
(deduped by `dedupe_key`, `ON CONFLICT DO NOTHING`) → bell (unread count) → click → mark read
(per-row or read-all). Repeat triggers inside a window collapse into one notification instead of spam.

### Reminder notebook

`email analysed` → `extracted.startsAt/recurrence` → reminders (one per occurrence for recurring
lectures) → `syncReminderNotifications` at T-24h and T-≤2h → tick done / delete / add manually.

## 5. Admin flow

```mermaid
flowchart TD
  A[Sign in as admin] --> O[Overview: accounts · content · threats · activity]
  O --> U[Users]
  U --> U1{manage}
  U1 -->|promote/demote| R[Role change · last-admin protected]
  U1 -->|suspend| S[Status=suspended + sessions deleted + audited]
  U1 -->|force sign-out| X[Sessions deleted]
  U1 -->|unlock| L[Lockout cleared]
  U1 -->|delete| D[Typed email confirm → cascade delete → audited]
  O --> SEC[Security monitor · polls 10s]
  SEC --> SEC1[Lift ban / unlock account / clear log]
  O --> B[Announcements → POST /api/admin/broadcast]
  O --> AU[Audit log · filter by action class]
```

Admin APIs accept only `role=admin`; non-admins receive **404** (the portal's existence isn't
advertised to ordinary accounts).

## 6. Error / edge flows

| Situation | What the user sees | Where handled |
| --- | --- | --- |
| Unauthenticated API | `401 You must be signed in` | `lib/api.ts withUser` |
| Signed-in non-admin hitting `/admin` | 404 page | `lib/admin.ts requireAdminPage` |
| Trial expired | Dashboard → `/trial`; API → `402 trialExpired` | `lib/trial.ts` + `withUser` + dashboard layout |
| Rate-limited | `429` + toast copy "you're going a bit fast" | `proxy.ts`, `lib/client.ts` |
| Mutation without anti-forgery header | `403 Request blocked` | `proxy.ts` |
| Validation failure | Inline field error (never a stack trace) | `lib/validation.ts` → `fail()` |
| Optimistic save fails | Toast + state rolls back to previous value | client managers |
| Empty data | Purpose-built empty state with the next best action | `components/ui.tsx EmptyState` |

## 7. Entry points summary

- **Sign-in:** `/login` (form · `?demo=1` prefill · guest trial CTA)
- **First login:** inbox auto-sync → analysis → notifications → dashboard
- **Cross-links:** notification bell → source page; course cards → filtered assignments; note →
  tests → source note; reminders → notebook; sidebar "Admin portal" for admins only
