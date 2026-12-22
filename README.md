# Family Expiry Tracker (`x_tracker`)

An internal, installable household web app (PWA) for tracking expiring documents, insurance policies, licences, payment cards, and subscriptions — with automated email reminders, browser-side OCR pre-fill, and an Indian Financial Year (Apr–Mar) tracker dashboard.

> Internal-only application: there is no public sign-up, billing, multi-household tenancy, or marketing landing page (`/` redirects to `/dashboard` or `/login`).

## Features

- **Invited-only Google OAuth**: Sign in restricted to `@gmail.com` / `@googlemail.com` addresses added to the household `members` table.
- **Role-based household access**: Every member can view, create, edit, renew, and delete items; admins also manage members and categories.
- **Financial Year (FY) Dashboard Tracker**:
  - Indian Financial Year (`Apr–Mar`) matrix grouped by household member with previous/next FY navigation.
  - Projects `one_time`, `yearly`, `half_yearly`, `quarterly`, and `monthly` payment schedules in INR (`₹`) anchored to the item's date.
  - **LIC policy support**: Separate **Last Premium Due Date** (stops recurring premium projections) and **Maturity Date** (`expiry_date`, rendered independently without adding a premium amount), with distinct reminders for both.
  - **Drag-and-drop member ordering**: Reorder household member rows via pointer drag or keyboard (`ArrowUp`/`ArrowDown` on the grip handle), persisted in Postgres.
  - Summary-first collapsed rows with Expand/Collapse all, inline Edit/Renew actions, and a searchable list of the 10 soonest upcoming items.
- **Renewals & Items Management**:
  - Filterable items list with watcher multi-select, optional notes, custom reminder offsets, and atomic renewals (`renewals` history row + `expiry_date` update in a single transaction).
  - Consistent item naming (`<Owner> · <Type> · ••<Last4>`) and locale-independent `DD-MM-YYYY` date display and inputs.
  - Permanent delete with confirmation dialogs (plus a dev-only admin bulk-delete action gated off in production).
- **Categories with Icon Picker**: Admin-configurable categories, default reminder offsets, and validated Lucide icons.
- **Client-side OCR Pre-fill**: Lazy-loaded browser-side `tesseract.js` scanning with file upload or live camera viewfinder (`getUserMedia`) for **Driving Licences**, **Passports** (MRZ + visual bio-page), and **Credit/Debit Cards** — always reviewed in the form before saving, never uploaded or auto-saved.
- **Automated Email Reminders**:
  - Daily cron endpoint (`GET /api/cron/reminders`, `30 3 * * *` UTC / 9:00 AM IST) with grace-window recovery, weekly overdue reminders, deduplication via `notification_logs`, and best-effort admin failure alerts.
  - Supports **Gmail SMTP** (`nodemailer`, recommended when no custom domain is configured) and **Resend**, with both plain-text and HTML-escaped email templates (including linkified `http(s)` notes URLs).
  - Safe `DRY_RUN_NOTIFICATIONS` mode (defaults to `true` outside production).
- **Installable PWA**: Web app manifest, standalone display mode, production-only service worker (`public/sw.js`) for offline shell/last-viewed page caching, mobile-first layout down to `360px`, and an iOS "Add to Home Screen" hint.

## Tech Stack

| Layer              | Technology                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| Framework          | Next.js 16 (App Router, Turbopack, `cacheComponents`, `partialPrefetching`), React 19, TypeScript |
| Styling & UI       | Tailwind CSS v4, shadcn/ui (`base-nova` on `@base-ui/react`), Lucide icons                        |
| Forms & Validation | React Hook Form, Zod 4                                                                            |
| Database & Auth    | Supabase Postgres + Auth (Google OAuth), Drizzle ORM (`postgres` 3.x), SQL migrations             |
| Notifications      | Nodemailer (Gmail SMTP) / Resend                                                                  |
| OCR                | Tesseract.js 7 (client-side only)                                                                 |
| Testing & Tooling  | Vitest 5 (jsdom 31), Testing Library, ESLint, Prettier, `pnpm`                                    |
| Hosting & CI/CD    | Vercel (production branch + Cron), GitHub Actions                                                 |

## Prerequisites

- **Node.js** `>= 24.15`
- **pnpm** (CI uses `pnpm` 12)
- A **Supabase** project with Google OAuth configured and SQL migrations applied

## Local Setup

1. **Install dependencies**

   ```bash
   pnpm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env.local
   ```

   Fill in the required values in `.env.local` (see [Environment Variables](#environment-variables) below). Environment variables are validated lazily in `src/lib/env.ts`.

3. **Apply database migrations**

   Run the SQL migrations in `supabase/migrations/` in order (`0001_init.sql` through `0006_member_sort_order.sql`) against your Supabase Postgres database (via the Supabase SQL Editor or Supabase CLI).

4. **Seed default categories and initial admin**

   Set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_NAME` in `.env.local`, then run:

   ```bash
   pnpm db:seed
   ```

   The seed script is idempotent and preserves any admin-customized category offsets.

5. **Start the development server**

   ```bash
   pnpm dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

All supported variables are documented in [`.env.example`](./.env.example).

| Group         | Variables                                                                                                                            | Notes                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Database      | `DATABASE_URL`                                                                                                                       | Supabase Postgres connection string (use pooled URL on Vercel)                                                            |
| Supabase Auth | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), `SUPABASE_SERVICE_ROLE_KEY` | Service role key is server-only for pre-registering invited users                                                         |
| Cron          | `CRON_SECRET`                                                                                                                        | Required Bearer token for `GET /api/cron/reminders`                                                                       |
| Email         | `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_PROVIDER`                                                 | Auto-uses Gmail SMTP when Gmail vars are set, else Resend (`EMAIL_PROVIDER=gmail\|resend` overrides)                      |
| App Behavior  | `APP_TIMEZONE`, `DRY_RUN_NOTIFICATIONS`, `APP_URL` _(optional)_                                                                      | `APP_TIMEZONE` defaults to `Asia/Kolkata`; `DRY_RUN_NOTIFICATIONS` must be explicitly `"true"` or `"false"` in production |
| Seeding       | `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`                                                                                                | Used only by `pnpm db:seed`                                                                                               |
| On Hold       | `WHATSAPP_*`, `ANTHROPIC_*`                                                                                                          | Reserved for paused Phase 4 (WhatsApp) and Phase 6 (Vision OCR)                                                           |

### Reminder Dry-Run Safety

When `DRY_RUN_NOTIFICATIONS=true`, reminder emails are logged to the server console and recorded in `notification_logs` with `provider_msg_id = 'dry-run'`. Before switching to live emails, clear dry-run rows so real reminders are not deduplicated away:

```sql
DELETE FROM notification_logs WHERE provider_msg_id = 'dry-run';
```

See [docs/ci-cd.md](./docs/ci-cd.md#2b-enabling-live-emails-gmail-smtp-or-resend) for Gmail App Password / Resend setup and manual cron testing.

## Scripts

| Command             | Description                                          |
| ------------------- | ---------------------------------------------------- |
| `pnpm dev`          | Start the Next.js development server                 |
| `pnpm build`        | Build the production bundle                          |
| `pnpm start`        | Start the production server locally                  |
| `pnpm lint`         | Run ESLint                                           |
| `pnpm typecheck`    | Run `next typegen && tsc --noEmit`                   |
| `pnpm test`         | Run Vitest unit tests once                           |
| `pnpm test:watch`   | Run Vitest in watch mode                             |
| `pnpm format`       | Format files with Prettier                           |
| `pnpm format:check` | Check Prettier formatting                            |
| `pnpm db:pull`      | Introspect database schema via `drizzle-kit pull`    |
| `pnpm db:seed`      | Seed default categories and the initial admin member |

## Project Structure

```text
.
├─ docs/                    # Architecture decisions, CI/CD guide, commit conventions
├─ public/                  # PWA icons, static images, production service worker (sw.js)
├─ scripts/                 # Idempotent DB seed script (seed.ts)
├─ supabase/migrations/     # SQL migrations (0001–0006, schema source of truth)
├─ vercel.json              # Production-only Vercel deploy config & daily cron schedule
└─ src/
   ├─ proxy.ts              # Next.js 16 session refresh & auth route guard
   ├─ db/                   # Drizzle client, schema mirror, and seed data
   ├─ app/
   │  ├─ (auth)/login/      # Google OAuth login
   │  ├─ (app)/             # Protected workspace: dashboard, items, members, categories
   │  ├─ auth/callback/     # OAuth callback & invited-member verification
   │  └─ api/cron/reminders/# Bearer-protected reminder cron endpoint
   ├─ components/           # Shell nav, FY tracker table, item/OCR dialogs, PWA & UI primitives
   └─ lib/                  # Pure domain logic (dates, FY matrix, reminders, OCR, email, env, auth)
```

## Security & Privacy

- **Minimal ID storage**: Only the last 4 alphanumeric characters (`id_last4`) are stored; full passport, Aadhaar, DL, policy, or card PAN numbers are never persisted or logged.
- **Notification redaction**: Trailing `••<Last4>` suffixes are stripped from outbound email subjects and bodies. Avoid putting full ID numbers in item `notes`, since notes are included in reminder emails.
- **Zero-upload OCR**: Images and raw OCR text remain strictly in the browser; 13–19 digit card numbers are masked even in in-memory OCR previews.
- **Database protection**: Row Level Security (RLS) is enabled on all tables and all database queries run server-side.
- **Auth enforcement**: Protected pages use `requireMember()` / `requireAdmin()`, and Server Actions / API routes use `requireMemberOrThrow()` / `requireAdminOrThrow()`.

## Branching & Deployment

- **`main`** — everyday development branch. GitHub Actions CI runs (`format:check`, `lint`, `typecheck`, `test`, `build`); Vercel skips deployments.
- **`production`** — deploy-only branch. After CI passes, Vercel automatically deploys via native Git integration (`vercel.json`).

Full setup and release steps are in [docs/ci-cd.md](./docs/ci-cd.md).

## Documentation

- [AGENTS.md](./AGENTS.md) — Repository rules, current status, conventions, and Next.js 16 gotchas
- [PLAN.md](./PLAN.md) — Original phased build plan
- [docs/decisions.md](./docs/decisions.md) — Architectural decisions and deviations from `PLAN.md`
- [docs/ci-cd.md](./docs/ci-cd.md) — CI/CD, Vercel, Supabase URLs, and live email cutover
- [docs/git-naming.md](./docs/git-naming.md) — Conventional Commits specification
