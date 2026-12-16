# AtlasFit — gym management SaaS (Morocco first)

Multi-tenant platform where any gym owner signs up, creates their gym and runs it:
members, subscriptions, manual payments in **Moroccan dirhams**, cash registers with
**blind counting**, QR-code check-in, staff with roles, and a tamper-proof activity log.
UI in **French and English**. The only online payment is the owner's monthly platform
subscription (PayPal — phase 2). See [`PLAN.md`](./PLAN.md) for the full product plan.

## Stack

Next.js 16 (App Router, Server Actions) · React 19 · TypeScript · Tailwind 4 + shadcn/ui (Base UI) ·
Drizzle ORM on Neon Postgres · Better Auth (email + password) · next-intl · Zod · Vitest.

## Getting started

```bash
npm install
cp .env.example .env.local      # then fill in DATABASE_URL and BETTER_AUTH_SECRET
npm run db:migrate              # creates tables + integrity triggers
npm run dev                     # http://localhost:3000
```

Make yourself platform admin (after signing up): `npm run make-admin -- you@example.com`, then open `/admin`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` | Generates route types, runs `tsc` |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (money, dates, permissions, redirects, WhatsApp links) |
| `npm run i18n:check` | Fails if any translation key used in code is missing in FR or EN |
| `npm run db:generate` | Generates a migration from schema changes |
| `npm run db:migrate` | Applies migrations |
| `npm run db:verify` | Proves the database guards (immutability, tenant isolation) on live data, then rolls back |
| `npm run make-admin -- <email>` | Grants platform-admin rights |

## Security model (summary)

- **Tenant isolation**: every query is scoped by the gym from the server session — never from user input.
  Database triggers also refuse rows whose client / plan / subscription belong to another gym.
- **Roles** (owner, manager, receptionist, coach) are enforced server-side in every action (`src/lib/permissions.ts`).
- **Money is append-only**: payments can't be edited or deleted — only voided with a reason (by a manager),
  and never once their cash register is closed. The audit log is append-only at the database level.
- **Blind cash count**: receptionists never see the expected amount; differences are logged as critical.
- Invitation links are single-use, expire after 7 days, are stored hashed and bound to one email.
- Strict security headers (CSP, HSTS, frame-ancestors none, …), rate-limited auth, private member photos
  validated by magic bytes, safe redirects.

Money is stored in integer centimes; calendar dates are computed in the gym's time zone.
