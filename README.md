# StudyForge

Full-stack assignment tracker for students: track coursework, summarise uploaded notes, generate
practice tests from them, surface YouTube lessons for anything unclear, analyse the student's inbox
into reminders, and notify on progress — with an admin portal, trials and a hardened security layer.

**Next.js (App Router) · TypeScript · PostgreSQL · Drizzle ORM · Tailwind CSS 4**

## Documentation

Everything about *what was built and why* lives in [`docs/`](docs/README.md):

| [PRD](docs/prd.md) · [TRD](docs/trd.md) · [App flow](docs/app-flow.md) · [UX/UI brief](docs/ux-ui-brief.md) · [Backend schema](docs/backend-schema.md) · [Implementation plan](docs/implementation-plan.md) |
| --- |

## Run it

```bash
npm install
npx drizzle-kit push --force     # apply schema to DATABASE_URL (.env)
npx tsx scripts/seed.ts          # optional — also seeds itself on first page load
npm run dev                      # http://localhost:3000
```

## Demo credentials

Defined once in [`src/lib/demo-credentials.ts`](src/lib/demo-credentials.ts) (they are preview
credentials by design — never reuse this pattern for real accounts):

- **Student:** `avery@studyforge.app` / `studyforge` — plus 12 more demo students
- **Admin:** `admin@studyforge.app` / `StudyForge-Admin-2026` (override via `ADMIN_EMAIL`/`ADMIN_PASSWORD`)
- **Trials:** 30 days on registration, 3 days for a no-sign-up guest trial; admins exempt

## Quality gates

```bash
npx next typegen && npm exec tsc -- --noEmit && npm run build
```
