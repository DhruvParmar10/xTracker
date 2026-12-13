# Family expiry tracker: build plan for the coding agent

For a coding agent (Claude Code or similar) · One household · Last updated 13 Dec 2026

## 0. How to use this document

Save it in the repo as `PLAN.md`. Add a short `AGENTS.md` (or `CLAUDE.md`) containing: “Follow PLAN.md. Work one phase at a time. Stop at the end of each phase and report.” Then start the agent with:

> Read PLAN.md fully. Do Phase 0 only. When its acceptance criteria pass, summarise what you did, list anything a human must do, and wait for me to say “next phase”.

## 1. Goal

A web app, installable as a PWA, for one household. It tracks things that expire (passports, licences, insurance policies, vehicle papers, subscriptions) and sends a WhatsApp reminder before each one lapses, with email as a fallback. Later it can store a scan and auto-fill details from a photo.

Non-goals: multiple households, public sign-ups, billing, a native mobile app.

## 2. Working rules for the agent

1. One phase at a time, one commit per task, conventional commit messages.
2. After every task run `pnpm lint`, `pnpm typecheck` and `pnpm test`. Don’t continue while any fails.
3. Don’t invent requirements. If something is ambiguous, pick the simplest option, record it in `docs/decisions.md` and continue. Ask the human only when a choice is hard to reverse.
4. Never commit secrets. Commit only `.env.example` with placeholder values.
5. Respect `DRY_RUN_NOTIFICATIONS`. When it is `true`, log the message that would be sent instead of sending it. Default it to `true` everywhere except production.
6. Never store or log full ID numbers (passport, Aadhaar, policy numbers). Store only `id_last4`. Never put an ID number in a WhatsApp or email message.
7. Keep business logic in pure functions under `src/lib` so it can be unit-tested without a database or network.
8. The database enforces correctness (constraints, unique indexes), not only app code.
9. PostgreSQL conventions: plural snake\_case tables, `<singular>_id` foreign keys, `timestamptz` timestamps, no quoted identifiers.
10. Server-side code does all database access. The browser never talks to the database directly.

## 3. Fixed stack

| Concern | Choice |
| --- | --- |
| Language and framework | TypeScript (strict), Next.js App Router (latest stable), Server Components and Server Actions |
| Package manager | pnpm |
| UI | Tailwind CSS + shadcn/ui |
| Forms and validation | React Hook Form + Zod |
| Database | Supabase Postgres, with separate dev and prod projects |
| Migrations | Supabase CLI SQL migrations are the source of truth (Appendix A) |
| Query layer | Drizzle ORM, schema generated with `drizzle-kit pull` after migrating |
| Auth | Supabase Auth, magic link, invite-only |
| File storage | Supabase Storage, private bucket `item-files` |
| Email | Resend |
| WhatsApp | Meta WhatsApp Cloud API through plain `fetch`, (hold for now) |
| Tests | Vitest for unit tests, one Playwright smoke test |
| CI | GitHub Actions: lint, typecheck, test |
| Hosting | Vercel (app and cron) |

## 4. Repository layout

```
.
├─ AGENTS.md
├─ PLAN.md
├─ vercel.json
├─ drizzle.config.ts
├─ .env.example
├─ docs/decisions.md
├─ scripts/seed.ts
├─ supabase/migrations/0001_init.sql
├─ public/            manifest, icons
└─ src/
   ├─ app/
   │  ├─ (auth)/login/
   │  ├─ (app)/          dashboard, items, members, categories
   │  └─ api/
   │     ├─ cron/reminders/route.ts
   │     ├─ whatsapp/webhook/route.ts
   │     └─ ocr/route.ts
   ├─ db/                schema.ts, index.ts
   ├─ lib/
   │  ├─ auth/           requireMember, requireAdmin
   │  ├─ reminders/      compute.ts, run.ts, compute.test.ts
   │  ├─ notify/         whatsapp.ts, email.ts, index.ts
   │  └─ ocr/
   └─ components/
```

## 5. Environment variables

List all of these in `.env.example`, validated at startup with Zod.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string (use the pooled URL on Vercel) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase client for auth |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only: invites, storage |
| `CRON_SECRET` | Protects the cron route |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_API_VERSION` | Meta Cloud API (hold for now) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Email |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | OCR; read the model name from env, never hard-code it |
| `APP_TIMEZONE` | `Asia/Kolkata` |
| `DRY_RUN_NOTIFICATIONS` | `true` or `false` |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME` | First admin for the seed script |

## 6. Phases

### Phase 0: Scaffold and tooling

- [ ] Add ESLint, Prettier, Vitest and a `typecheck` script.
- [ ] Add the GitHub Actions workflow (lint, typecheck, test).
- [ ] Add `.env.example`, a Zod env loader, `docs/decisions.md` and a minimal README.

Acceptance: a clean clone runs `pnpm install && pnpm dev`, and CI is green.

### Phase 1: Database and auth

- [ ] Generate `src/db/schema.ts` with `drizzle-kit pull`. Create `src/db/index.ts` (pooled connection, `prepare: false`).
- [ ] Supabase SSR auth helpers, a `/login` page with magic link and an `/auth/callback` route.
- [ ] In the callback, look the user up in `members` by email. If there is no match, sign out and show “This email hasn’t been invited.” If `auth_user_id` is empty, set it.
- [ ] Write `requireMember()` and `requireAdmin()`. Middleware redirects unauthenticated users from `(app)` routes to `/login`.
- [ ] `scripts/seed.ts`: seed categories (below) and one admin member from `SEED_ADMIN_EMAIL`.

Seed categories and default offsets (days before expiry):\
These offsets can also be configured from application.

| Category | Offsets |
| --- | --- |
| Passport | 180, 90, 30, 7, 1 |
| Driving licence | 60, 30, 15, 7, 1 |
| Vehicle insurance | 30, 15, 7, 1 |
| PUC certificate | 15, 7, 1 |
| Health insurance | 30, 15, 7, 1 |
| Other | 60, 30, 15, 7, 1 |

Acceptance: only an invited email can sign in; every `(app)` route redirects to `/login` when signed out.

### Phase 2: Items, members and dashboard

- [ ] Members page (admin only): create and edit members (name, WhatsApp number in E.164, email, role, alerts toggle). Inviting a member calls the Supabase admin invite API.
- [ ] Categories page (admin only): CRUD with an offsets editor.
- [ ] Items: list with filters (status, category, owner), create and edit forms validated by Zod, watchers multi-select, archive action.
- [ ] Dashboard: active items sorted by expiry date, with colour coding: red when expired or under 30 days, amber under 90 days, green otherwise.
- [ ] “Mark renewed” dialog asks for the new expiry date and, in one transaction, inserts a `renewals` row and updates `items.expiry_date`.
- [ ] Default permission: every member can view and edit all items; only admins manage members and categories. Record this in `docs/decisions.md`.

Acceptance: you can add an item, see it on the dashboard with the right colour, renew it, and see a renewals row. Unit tests cover the colour-band function and Zod schemas.

### Phase 3: Reminder engine (email only)

Build and test the engine before touching WhatsApp.

- [ ] `src/lib/reminders/compute.ts`: a pure function with no I/O.

```ts
computeDueReminders(input: {
  today: string                    // YYYY-MM-DD in APP_TIMEZONE
  items: Item[]                    // active items only
  categoryOffsets: Record<string, number[]>
  watchers: { itemId: string; memberId: string }[]
  members: Member[]
  sentLog: { itemId: string; memberId: string; expiryDate: string; daysBefore: number }[]
}): { itemId; memberId; expiryDate; daysLeft; daysBefore; kind: 'upcoming' | 'expired' }[]
```

Rules:

1. Offsets for an item are `offsets_override`, else its category’s `default_offsets`, else `{60,30,15,7,1}`. Always add `0` (the expiry day).
2. `daysLeft = expiry_date - today` in whole days.
3. Upcoming: an offset `o` is due when `daysLeft` is `o`, `o-1` or `o-2` (a two-day grace window that recovers from a missed cron run). Only the smallest matching offset is used, and `daysBefore` records that offset.
4. Expired: when `daysLeft < 0` and `daysLeft % 7 === 0`, send a weekly overdue reminder with `daysBefore = daysLeft`.
5. Recipients: the owner plus watchers, excluding members where `has_alerts_enabled` is false.
6. At most one reminder per item per member per run.
7. Skip any candidate that already has a `sentLog` row for the same item, member, `expiryDate` and `daysBefore`.

- [ ] Unit tests (Vitest) must cover: an exact offset hit; no match; `offsets_override` beating the category; the expiry day; weekly overdue at -7 and -14 but not -3; the grace window; one reminder per run; already sent (skipped); a failed attempt not blocking; alerts disabled; archived items; month, year and leap-day boundaries; and a renewed item (new `expiry_date`) reminding again.
- [ ] `src/lib/reminders/run.ts`: load data, call `computeDueReminders`, send each reminder, write `notification_logs` (`sent` or `failed`), and return a summary `{ considered, due, sent, failed, skipped }`.
- [ ] Compute `today` with `APP_TIMEZONE`, for example `new Date().toLocaleDateString('en-CA', { timeZone })`.
- [ ] `GET /api/cron/reminders`: reject unless the `Authorization` header equals `Bearer ${CRON_SECRET}`. Vercel Cron sends this header automatically when `CRON_SECRET` is set.
- [ ] `vercel.json` schedule `30 3 * * *`, which is 9:00 AM IST because Vercel cron runs in UTC. Vercel’s free plan may fire it some time within that hour; check current cron limits in Vercel’s docs.
- [ ] Email sender via Resend. Respect `DRY_RUN_NOTIFICATIONS`.
- [ ] An admin “Send test reminder” button that sends to the signed-in member only.

Acceptance: with seeded items, calling the cron route locally in dry-run mode logs the expected reminders. Calling it twice never produces duplicates. All engine tests pass.

### Phase 4: WhatsApp (hold for now)

- [ ] `src/lib/notify/whatsapp.ts`: send a template message with `POST https://graph.facebook.com/{WHATSAPP_API_VERSION}/{WHATSAPP_PHONE_NUMBER_ID}/messages`, bearer auth, body `{ messaging_product: 'whatsapp', to, type: 'template', template: { name, language: { code: 'en' }, components: [{ type: 'body', parameters: [...] }] } }`.
- [ ] Use two templates (Appendix B): `document_expiry_reminder` for upcoming and `document_expired_notice` for overdue.
- [ ] Sanitise template parameters: no newlines or tabs, no runs of four or more spaces, and truncate long titles.
- [ ] Delivery order: WhatsApp first. On failure, or when the member has no number, send email. Log every attempt in `notification_logs` with its channel, status and `provider_msg_id`.
- [ ] `GET /api/whatsapp/webhook` answers Meta’s verification (`hub.mode`, `hub.verify_token`, `hub.challenge`).
- [ ] `POST /api/whatsapp/webhook` verifies the `X-Hub-Signature-256` header against `WHATSAPP_APP_SECRET`, then records delivery statuses. Reject bad signatures with 401.
- [ ] Unit-test the payload builder, the sanitiser, the signature check and the fallback logic with a mocked `fetch`.

Acceptance: with a real token and a test recipient, a reminder arrives on WhatsApp. A forced WhatsApp failure produces an email instead, and a log row for each attempt.

### Phase 5: PWA

- [ ] Web app manifest (name, icons 192 and 512, `display: standalone`, theme colour) and a minimal service worker (for example Serwist) that caches the app shell and the last-viewed dashboard.
- [ ] A mobile-first layout checked at 360 px width.
- [ ] An install hint for iOS (Share, then Add to Home Screen).

Acceptance: Lighthouse reports the app as installable, and the dashboard opens offline with the last-seen data.

### Phase 6: Files and OCR (hold for now)

- [ ] Private Supabase Storage bucket `item-files`. Upload through a server action, store the path in `item_files`, and show files through short-lived signed URLs.
- [ ] A camera input: `<input type="file" accept="image/*" capture="environment">`. Resize large images client-side before upload.
- [ ] `POST /api/ocr`: send the image to the Anthropic API and ask for JSON only, matching `{ document_type, title, issue_date, expiry_date, id_last4, confidence }`. Validate the result with Zod. Tell the model to return only the last four characters of any ID number.
- [ ] Never auto-save. Show the extracted values in an editable confirmation form and let the user correct them before saving.
- [ ] Don’t log images or raw model responses that contain personal data.

Acceptance: photograph a document, review the pre-filled form, save, and see the item and its file.

### Phase 7: Hardening and deploy

- [ ] RLS stays enabled on every table. Add explicit policies only if something in the browser needs direct access (by default nothing does).
- [ ] Rate-limit `/api/ocr` and the login endpoint.
- [ ] Make the cron run email the admin a summary whenever any send fails or the run throws.
- [ ] Security headers (CSP, `X-Content-Type-Options`, `Referrer-Policy`).
- [ ] Write `docs/runbook.md`: how to rotate tokens, restore a backup, add a member, and re-run the cron manually.
- [ ] Production Vercel project with environment variables set and `DRY_RUN_NOTIFICATIONS=false`.
- [ ] Backups: a scheduled `pg_dump` job or Supabase’s paid backups, plus a documented restore test.

Acceptance: the production cron runs on schedule, a real reminder is delivered, and a restore from backup has been tried once.

## 7. Definition of done for every phase

- Lint, typecheck and tests pass in CI.
- New behaviour has tests where it contains logic.
- No secrets, ID numbers or personal data in logs or commits.
- `docs/decisions.md` records any assumption made.
- The agent’s report lists what changed, what to try manually, and what a human still has to do.

## 8. Tasks only the human can do

1. Create two Supabase projects (dev and prod). Turn off public sign-ups and set the site URL and redirect URLs.
2. Create a Meta developer app and a WhatsApp Business account, add a phone number that isn’t already on WhatsApp, and set the billing currency to INR. Create a system-user access token and submit the two Utility templates in Appendix B. Approval can take a while, so start early.
3. Create a Resend account and verify a sender domain or address.
4. Create the Vercel project, connect the repo and add environment variables.
5. Create an Anthropic API key (needed for Phase 6 only).
6. Enter the family’s real members, WhatsApp numbers and emails.

## Appendix A: SQL migration (`supabase/migrations/0001_init.sql`)

```sql
create type member_role as enum ('admin', 'member');
create type item_status as enum ('active', 'archived');
create type notification_channel as enum ('whatsapp', 'email');
create type notification_status as enum ('sent', 'failed');

create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table members (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  name text not null,
  whatsapp_number text check (whatsapp_number ~ '^\+[1-9][0-9]{7,14}$'),
  email text unique,
  role member_role not null default 'member',
  has_alerts_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  default_offsets int[] not null default '{60,30,15,7,1}'
    check (cardinality(default_offsets) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table items (
  id uuid primary key default gen_random_uuid(),
  owner_member_id uuid not null references members (id) on delete restrict,
  category_id uuid references categories (id) on delete set null,
  title text not null,
  id_last4 text check (id_last4 ~ '^[A-Za-z0-9]{1,4}$'),
  issue_date date,
  expiry_date date not null,
  offsets_override int[]
    check (offsets_override is null or cardinality(offsets_override) > 0),
  status item_status not null default 'active',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint items_expiry_after_issue_check
    check (issue_date is null or expiry_date >= issue_date)
);

create table item_watchers (
  item_id uuid not null references items (id) on delete cascade,
  member_id uuid not null references members (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, member_id)
);

create table item_files (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items (id) on delete cascade,
  storage_path text not null,
  mime_type text,
  created_at timestamptz not null default now()
);

create table renewals (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items (id) on delete cascade,
  old_expiry date not null,
  new_expiry date not null,
  renewed_at timestamptz not null default now(),
  constraint renewals_new_expiry_after_old_check check (new_expiry > old_expiry)
);

create table notification_logs (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items (id) on delete cascade,
  member_id uuid not null references members (id) on delete cascade,
  expiry_date date not null,
  days_before int not null,
  channel notification_channel not null,
  status notification_status not null,
  provider_msg_id text,
  sent_at timestamptz not null default now()
);

create index idx_items_owner_member_id on items (owner_member_id);
create index idx_items_category_id on items (category_id);
create index idx_items_expiry_date on items (expiry_date) where status = 'active';
create index idx_item_watchers_member_id on item_watchers (member_id);
create index idx_item_files_item_id on item_files (item_id);
create index idx_renewals_item_id on renewals (item_id);
create index idx_notification_logs_member_id on notification_logs (member_id);

create unique index idx_notification_logs_dedupe
  on notification_logs (item_id, member_id, expiry_date, days_before, channel)
  where status = 'sent';

create trigger trg_members_updated_at before update on members
  for each row execute function update_updated_at();
create trigger trg_categories_updated_at before update on categories
  for each row execute function update_updated_at();
create trigger trg_items_updated_at before update on items
  for each row execute function update_updated_at();

alter table members enable row level security;
alter table categories enable row level security;
alter table items enable row level security;
alter table item_watchers enable row level security;
alter table item_files enable row level security;
alter table renewals enable row level security;
alter table notification_logs enable row level security;
```
