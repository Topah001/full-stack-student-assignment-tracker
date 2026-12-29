# StudyForge — documentation

Product, technical and design documentation for StudyForge: a full-stack assignment tracker for
students that summarises uploaded notes, generates practice tests from them, surfaces YouTube
lessons for clarification, analyses the student's inbox into reminders, and notifies on progress.

| Document | What it answers |
| --- | --- |
| [PRD](./prd.md) | Why this exists, who it serves, what's in and out of scope, how success is measured |
| [TRD](./trd.md) | Architecture, stack, module boundaries, security design, failure modes, known gaps |
| [App flow](./app-flow.md) | Screens, routes, state machines and the journeys through them (student, guest, admin) |
| [UX/UI brief](./ux-ui-brief.md) | Design principles, tokens, typography, motion language, iconography, responsive & a11y rules |
| [Backend schema](./backend-schema.md) | Every table, column, relationship, index and JSONB shape in PostgreSQL |
| [Implementation plan](./implementation-plan.md) | Phases shipped, file map, runbook, and the roadmap for what's next |

## Quick start

```bash
npm install
npx drizzle-kit push          # apply schema to DATABASE_URL
npx tsx scripts/seed.ts       # optional: seed is also idempotent on first page load
npm run dev                   # or: npm run build && npm run start
```

Demo credentials (see `src/lib/demo-credentials.ts` — the single source of truth for them):

- Student: `avery@studyforge.app` / `studyforge` (+ 12 more demo students)
- Admin: `admin@studyforge.app` / `StudyForge-Admin-2026` (local only; a live site needs its own `ADMIN_PASSWORD`)

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | required | PostgreSQL connection string |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | demo defaults (local only) | First admin account. Not created on a live site until `ADMIN_PASSWORD` is set |
| `SMTP_USER` / `SMTP_PASS` | off | Mailbox that sends password reset emails. `SMTP_HOST` defaults to Gmail. Without `SMTP_PORT` it tries 465, then 587; with it, only that port |
| `ADMIN_RECOVERY_EMAIL` | `SMTP_USER` | Where the built-in admin's reset link and the test email go |
| `APP_URL` | the live address | Base address for emailed links. Never taken from the request |
| `FRAME_ANCESTORS` | `'self' https:` | Who may frame the app (`'self'` on a standalone deploy) |
| `TRUSTED_PROXY_HOPS` | `1` | How many `X-Forwarded-For` entries are trusted proxies |
| `RATE_LIMIT_API_PER_MIN` | `240` | Per-IP API requests per minute for browsers |
| `RATE_LIMIT_AUTH_PER_MIN` | `10` | Per-IP sign-in attempts per minute |

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server (Turbopack) |
| `npm run build` / `npm run start` | Production build / server |
| `npx drizzle-kit push` | Apply `src/db/schema.ts` to the database |
| `npx tsx scripts/seed.ts` | Seed demo workspace + admin (idempotent; loads `.env` itself) |
| `npx tsx scripts/demo-passwords.ts` | Reset demo accounts to the demo password |
| `npm exec tsc -- --noEmit` | Type check (also run `npx next typegen` first) |
