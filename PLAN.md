# AtlasFit — Gym management SaaS (Morocco first)

> Working name: **AtlasFit** (change it in `src/lib/brand.ts`).

## Vision
A multi-tenant platform where **any gym owner** signs up, creates their gym and manages
members, subscriptions, payments, attendance and staff. Owners pay a **monthly platform
subscription via PayPal**. Nothing else in the platform handles electronic payments: member
payments are collected at the gym (cash, card terminal, transfer…) and **recorded** in the app.

- Market: Morocco first. Currency: **MAD (DH)** everywhere in the product.
- UI languages: **French (default) and English** only.
- Free trial: **14 days**.

## Levels
1. **Platform admin** (us): all gyms, trials, subscriptions, platform revenue, suspend/reactivate.
2. **Gym** (tenant): owner + staff with roles — `owner`, `manager`, `receptionist`, `coach`.
3. **Member** (adhérent): profile, subscription, QR code (member portal: phase 3).

## Value pillars (why owners pay)
1. **Control of money and staff even when absent** — per-staff cash register (caisse) with
   opening/closing and discrepancy detection, append-only activity journal, payments can be
   voided (with reason) but never deleted, alerts on sensitive actions.
2. **Owner dashboard in the pocket** — today's revenue, who is in, expiring, debts.
3. **Debt tracking (crédit)** — partial payments, outstanding balance per member.
4. **Retention** — expiring this week, inactive members, one-click WhatsApp reminders.
5. **Anti-fraud check-in** — QR scan shows the member photo; access denied when expired,
   outside allowed hours, or session quota exhausted.
6. **Professional image** — branded receipts, public gym page, member app (later phases).

## Phases
| Phase | Scope |
|---|---|
| 0 Foundation | Next.js, Neon Postgres, FR/EN, MAD, auth, gym signup/onboarding, security baseline |
| 1 Core (MVP) | staff & roles & invitations, members, plans, subscriptions (freeze/renew), payments & debts, cash register, activity journal, QR check-in with photo, dashboard |
| 2 Platform billing | PayPal Subscriptions (EUR charge, MAD shown), 14-day trial, webhooks, read-only mode, platform admin |
| 3 Value add | WhatsApp reminders, inactive members, public gym page, member portal (PWA), PDF receipts, expenses & profit |
| 4 Expansion | classes & booking, training programs, multi-branch |

## PayPal & currency
PayPal does not support MAD as a transaction currency. The price is defined in MAD in the
platform admin; the PayPal plan charges the fixed EUR equivalent and the Moroccan bank debits
the card in MAD. MAD is shown everywhere else.

## Tech
Next.js (App Router) · TypeScript · Tailwind + shadcn/ui · next-intl · Drizzle ORM ·
Neon Postgres (serverless driver, real transactions) · Better Auth (organization + admin
plugins) · Zod · Vercel.

## Security baseline
- Every query is scoped by `organization_id` through a single server-side context helper.
- Role-based permissions checked server-side in every action (never trusted from the client).
- Zod validation on every input; money stored as integer centimes.
- Append-only audit log enforced by a database trigger.
- Payments are never deleted (void with reason); one open cash session per staff member.
- Rate-limited auth, secure cookies, strict security headers, private member photos served
  through an authenticated route.
