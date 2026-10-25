# Backend schema — StudyForge

PostgreSQL schema as declared in `src/db/schema.ts` (Drizzle ORM, `drizzle-kit push` applies it).
Conventions: UUID v4 primary keys, `timestamptz` for all timestamps, `text` for enums (values
documented below), `jsonb` for structured payloads, every student-owned row carries `user_id`.

## 1. Entity relationships

```mermaid
erDiagram
  users ||--o{ sessions : "cookie sessions (token hashed)"
  users ||--o{ courses : owns
  users ||--o{ assignments : owns
  users ||--o{ notes : owns
  users ||--o{ quizzes : owns
  users ||--o{ quiz_attempts : owns
  users ||--o{ notifications : owns
  users ||--o{ emails : owns
  users ||--o{ reminders : owns
  courses ||--o{ assignments : "course_id (set null)"
  courses ||--o{ notes : "course_id (set null)"
  courses ||--o{ quizzes : "course_id (set null)"
  courses ||--o{ reminders : "course_id (set null)"
  notes ||--o{ quizzes : "note_id (cascade)"
  notes ||--o{ reminders : "email->note provenance"
  quizzes ||--o{ quiz_attempts : "quiz_id (cascade)"
  emails ||--o{ reminders : "email_id (set null)"
  users ||--o{ admin_audit_logs : "actor (no FK, by design)"
```

## 2. Tables

### `users`
| Column | Type | Default / notes |
| --- | --- | --- |
| `id` | uuid | PK |
| `email` | text | **unique index** `users_email_unique` |
| `name` | text | |
| `password_hash` | text | `salt:digest` (scrypt, 64-byte digest) |
| `institution`, `program` | text | `''` |
| `accent` | text | `'indigo'` |
| `role` | text | `'student' \| 'admin'` |
| `status` | text | `'active' \| 'suspended'` |
| `last_login_at` | timestamptz | set on login |
| `trial_kind` | text | `'registered' \| 'guest'` |
| `trial_ends_at` | timestamptz | **NULL = no expiry** (admin / pre-trial) |
| `created_at` | timestamptz | `now()` |

### `sessions`
`token` (PK, **SHA-256 of the cookie value**), `user_id` → users `cascade`, `expires_at` (30 days),
`created_at`. Index: `sessions_user_idx`. Expired rows are pruned opportunistically on new logins.

### `courses`
`id`, `user_id` (cascade), `name`, `code`, `instructor`, `color` (`indigo|violet|sky|emerald|amber|rose`),
`credits` (int, 3), `created_at`. Index: `courses_user_idx`.

### `assignments`
`id`, `user_id` (cascade), `course_id` (→ courses, **set null**), `title`, `description`,
`type` (`homework|problem-set|essay|project|lab|reading|quiz|report`),
`status` (`todo|in_progress|submitted|graded`), `priority` (`low|medium|high`),
`progress` (int 0–100), `estimated_hours` (real), `due_at` (nullable),
`grade` (int 0–100, nullable), `completed_at`, `created_at`, `updated_at`.
Index: `assignments_user_idx`.

### `notes`
`id`, `user_id`, `course_id` (set null), `title`, `content` (text), `summary`, JSONB:
`key_points` (`string[]`), `keywords` (`{term,count}[]`), `topics` (`string[]`),
`resources` (`{title,channel,url,topic,kind:'curated'|'search'}[]`),
`word_count`, `reading_minutes`, `created_at`, `updated_at`. Index: `notes_user_idx`.

### `quizzes`
`id`, `user_id`, `note_id` (**cascade** — deleting a note removes its tests), `course_id`,
`title`, `difficulty` (`quick|mixed|deep`), `questions` (jsonb array, shape below), `created_at`.
Index: `quizzes_user_idx`.

```jsonc
// questions[i]
{
  "id": "q…",                     // unique within the quiz
  "type": "mcq" | "truefalse" | "short",
  "prompt": "…",
  "options": ["…"],               // [] for short answers
  "answer": "…",                  // canonical answer (basis for grading)
  "explanation": "…",             // shown after grading
  "topic": "…",                   // concept label
  "points": 1 | 2 | 3
}
```

### `quiz_attempts`
`id`, `quiz_id` (cascade), `user_id` (cascade), `score` (correct count), `total` (question count),
`answers` (jsonb `questionId → response`), `created_at`. Index: `attempts_quiz_idx`.
Best score per quiz = `max(score/total)` computed in queries.

### `notifications`
`id`, `user_id` (cascade), `type` (`info|deadline|progress|grade|quiz|note`),
`title` (≤200), `body` (≤500), `href` (**validated in-app: relative path only**), `dedupe_key`,
`read` (bool), `created_at`.
Indexes: **`notifications_dedupe_unique` on `dedupe_key` (global)** + `notifications_user_idx`.
Dedupe keys embed context so global uniqueness is safe: `overdue:{id}:{hour}`,
`milestone:{id}:{25|50|75|100}`, `email:{emailId}`, `rem:{reminderId}:{24h|soon}`,
`broadcast:{broadcastId}:{userId}`, `attempt:{attemptId}`. Writers use `ON CONFLICT DO NOTHING`.

### `emails`
`id`, `user_id` (cascade), `provider` (`demo|manual` — room for OAuth/IMAP),
`external_id` + `user_id` → **unique** (`emails_user_external_unique`, makes inbox sync idempotent),
`from_address`, `from_name`, `subject`, `body`, `received_at`,
`category` (`exam|deadline|lecture|event|booking|general`), `importance` (`high|medium|low`),
`summary`, `action_items` (jsonb `string[]`), `extracted` (jsonb, shape below), `processed_at`
(nullable = unprocessed queue), `archived` (bool), `created_at`.

```jsonc
// extracted
{
  "startsAt": "ISO | null",
  "endsAt": "ISO | null",
  "allDay": false,
  "location": "Lecture Hall B | 'Online (Zoom)' | null",
  "courseCode": "CS 301 | null",
  "recurrence": { "weekdays": [1,3], "hour": 10, "minute": 0 } | null,
  "online": true
}
```

### `reminders`
`id`, `user_id` (cascade), `email_id` (→ emails, **set null**), `course_id` (set null),
`kind` (`custom|lecture|exam|deadline|event|booking`), `title`, `details`, `location`,
`starts_at`, `done` (bool), `created_at`. Index: **`reminders_user_idx (user_id, starts_at)`**
— the "coming up" query filters `user_id + starts_at > now()`.

### `admin_audit_logs` (append-only)
`id`, `actor_id` (uuid, **no FK on purpose**), `actor_email`, `action`, `target_type`, `target_id`,
`target_label`, `details` (jsonb), `ip`, `created_at`.
Indexes: `audit_created_idx`, `audit_action_idx`. Actions: `user.promote|demote|suspend|reactivate|
signout|unlock|delete`, `security.unban|unlock|clear`, `broadcast.send`. No FKs ⇒ history survives
account deletion; no update/delete path exists in the app (append-only by construction).

## 3. Invariants & rules

1. **Ownership:** every read/update/delete filters `… = user_id`; client-supplied course ids are
   verified against the owner before use (`ownedCourseId`) → cross-account linking is impossible.
2. **Cascade policy:** user-owned data dies with the user (`cascade`); course references are
   `set null` so deleting a module never destroys student work.
3. **Status + progress coupling:** `submitted|graded` force `progress = 100`; `graded` sets
   `completed_at`; `grade` nullable until graded.
4. **Trials:** admin exempt; `trial_ends_at IS NULL` = unbounded (never retro-locks old rows).
5. **Suspension:** checked on every session resolve → live sessions stop resolving immediately;
   suspension also deletes `sessions` rows.
6. **Deleting an account** cascades everything except `admin_audit_logs`, which keeps
   `actor_email`/`target_label` snapshots for accountability.

## 4. Seed data (`src/db/seed.ts`, idempotent)

| Data | Volume |
| --- | --- |
| Demo student Avery | 5 courses · 12 assignments across all statuses/grades · 4 analysed notes (each with 6 generated questions) · 2 quiz attempts · inbox (7 emails, 8 reminders) · notifications |
| Demo admin | 1 (from `lib/admin-bootstrap.ts`, env-overridable) |
| Student cohort | 12 accounts with varied activity, join dates, trials (1 suspended spam account) |
| History | 1 broadcast announcement + 1 suspension entry in the audit log |

`scripts/seed.ts` runs it from the CLI; it also self-heals on first HTTP request (`ensureSeeded`).
Demo credentials are defined **once** in `src/lib/demo-credentials.ts`.

## 5. Applying changes

```bash
npx drizzle-kit push --force     # apply src/db/schema.ts to DATABASE_URL
```

Additive columns get defaults so existing rows stay valid (`role`, `status`, `trial_kind` were added
this way). Destructive changes need a migration file and an update of this document.
