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

## Put it online

Set two environment variables on the host, then deploy with `npm run build` and `npm start`:

- `DATABASE_URL`: the address of a PostgreSQL database. The tables are created when the app starts.
- `ADMIN_PASSWORD`: your own admin password. Never use the one below. It is only read when the admin account is first created; after that, change it in the admin area under **Your password**.
- `SMTP_USER` and `SMTP_PASS` (optional): turn on forgotten-password emails. For Gmail, use your address and an [app password](https://support.google.com/accounts/answer/185833). The built-in admin (`admin@studyforge.app`) is not a real mailbox, so its link goes to `SMTP_USER`, or to `ADMIN_RECOVERY_EMAIL` if set. Every other account's link goes to its own address. Test it in the admin area under **Your password**.
- `APP_URL` (optional): the site's address, used in emailed links. Set it if the site moves.
- `DEMO_MODE` (optional): leave it unset or `false` on a live site. Demo mode creates the public demo accounts. It is on by default only outside production.

If the host checks a page to see that the app is up, point it at `/login`. There is no `/health` page, and
`/api/health` queries the database each time, which can use up a free database plan.

## Demo credentials

Defined once in [`src/lib/demo-credentials.ts`](src/lib/demo-credentials.ts) (they are preview
credentials by design — never reuse this pattern for real accounts):

- **Student:** `avery@studyforge.app` / `studyforge` — plus 12 more demo students
- **Admin (local only):** `admin@studyforge.app` / `StudyForge-Admin-2026`. A live site has no admin until you set `ADMIN_PASSWORD`
- **Trials:** 30 days on registration, 3 days for a no-sign-up guest trial; admins exempt. There is no paid plan yet, so an expired account can renew its free days
- **Inbox:** the inbox holds generated sample mail. StudyForge does not read a real university inbox yet

## Quality gates

```bash
npx next typegen && npm exec tsc -- --noEmit && npm run build
npm test   # node:test through tsx
```
