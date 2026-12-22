# AGENTS.md — Family Expiry Tracker (`x_tracker`)

Internal-only household web app (installable PWA) for tracking expiring documents, policies, licences, cards, and subscriptions, with automated reminders and browser-side OCR pre-fill. No public sign-up, billing, multi-household tenancy, or landing page (`/` redirects to `/dashboard` or `/login`).

Key references:
- `PLAN.md` — original phased build plan and target requirements
- `docs/decisions.md` — living log of architectural decisions and deviations from `PLAN.md`
- `docs/ci-cd.md` — `main` vs `production` branch flow, Vercel setup, and live email cutover
- `docs/git-naming.md` — Conventional Commits specification

## 1. Working Rules

1. **Follow `PLAN.md` for planned phases**: work one phase at a time, stop at the end of each phase, and report what changed, what to verify manually, and what requires human action.
2. **Verify before finishing**: run `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, and `pnpm test` (add `pnpm build` for route, config, prerender, or caching changes — this matches `.github/workflows/ci.yml`). Don't leave any check failing.
3. **Git commits**: follow `docs/git-naming.md` (Conventional Commits, e.g., `feat(dashboard): ...`, `fix(items): ...`). Commit changes cleanly whenever appropriate.
4. **Branching & CD**:
   - `main` is development (GitHub Actions CI runs; Vercel skips deploys).
   - `production` is deploy-only (CI passes → Vercel native Git deploy). Never assume pushing to `main` deploys to production.
5. **Decisions & scope**: don't invent requirements. For minor ambiguities, pick the simplest option and record it in `docs/decisions.md`. Ask the user before hard-to-reverse choices (schema drops, prod data deletes, auth model changes).
6. **Secrets & env vars**: never commit secrets or read/print `.env.local` values into docs/commits. Add new env vars to `.env.example` and validate lazily in `src/lib/env.ts` so a clean clone runs without external secrets.
7. **Dry-run safety**: respect `DRY_RUN_NOTIFICATIONS` (defaults to `true` outside production; must be explicit `"true"` or `"false"` in production). Before enabling live sends after dry-run testing, clear dry-run rows (`DELETE FROM notification_logs WHERE provider_msg_id = 'dry-run';`) so real reminders aren't deduplicated away.
8. **Pure domain logic & tests**: keep business logic in pure functions under `src/lib/` with Vitest unit tests. All database access stays server-side.

## 2. Current State vs `PLAN.md`

- **Implemented**: Phase 0 (tooling/CI), Phase 1 (DB + auth), Phase 2 (members/categories/items/dashboard), Phase 3 (email reminder engine + cron), Phase 5 (PWA + offline shell + caching), client-side OCR pre-fill (Driving Licence, Passport, Credit/Debit Cards), and the Indian Financial Year (Apr–Mar) Dashboard Tracker revamp.
- **On hold**: Phase 4 (WhatsApp Cloud API + webhook), Phase 6 server-side scan storage (Supabase `item-files` bucket + Anthropic Vision API), Phase 7 full hardening/runbook.
- **Intentional deviations from `PLAN.md`**:
  - **Single shared Supabase project** for dev and prod.
  - **Google OAuth + invited-only Gmail** instead of magic links.
  - **No `archived` item status**: removed in `0003_remove_archived_items.sql` in favor of permanent delete with confirmation.
  - **Client-side Tesseract.js OCR only**: no scan upload or server-side PII storage.
  - **Gmail SMTP (`nodemailer`)** supported alongside Resend (preferred when no custom domain is configured).
  - **Send test reminder button** was removed from the dashboard.

## 3. Security & Privacy Invariants

- **Never store, log, or send full ID numbers** (passport, Aadhaar, DL, policy number, or card PAN). Store only `id_last4` (`^[A-Za-z0-9]{1,4}$`).
- **Strip ID suffixes from outbound messages**: use `stripIdSuffixForNotification` (`src/lib/items/title.ts`) for email subjects/bodies.
- **Card OCR masking**: mask 13–19 digit card numbers even in in-memory raw OCR previews. OCR images and raw text must never leave the browser or be logged.
- **Notes in emails**: `items.notes` is included in reminder emails (HTML-escaped, `http(s)` URLs linkified). Remind users not to place full ID numbers inside `notes`.
- **Auth guards**:
  - Server Components/pages: `requireMember()` / `requireAdmin()`.
  - Server Actions & API routes: `requireMemberOrThrow()` / `requireAdminOrThrow()`.
  - Only `@gmail.com` / `@googlemail.com` addresses existing in `members` can sign in.
  - Every member can view/edit/renew/delete all items; only admins manage members and categories.
- **Dev-only destructive actions**: e.g., `deleteAllItemsAction` must remain gated by both `requireAdminOrThrow()` and `process.env.NODE_ENV !== "production"`.
- **Database**: RLS stays enabled on every table. The browser never queries Postgres directly.
- **Cron endpoint**: `GET /api/cron/reminders` rejects requests unless `Authorization` equals `Bearer ${CRON_SECRET}`. Schedule in `vercel.json` is `30 3 * * *` UTC (9:00 AM IST).

## 4. App & Domain Conventions

- **Dates (`src/lib/dates.ts`)**:
  - Display, inputs (`DateInput`), error messages, and emails **must** use locale-independent `DD-MM-YYYY` (`formatDisplayDate`).
  - Postgres `date` columns and internal math (`diffDays`, `parseIsoDateParts`) **must** stay canonical `YYYY-MM-DD`.
  - Zod schemas accept both formats and normalize to `YYYY-MM-DD`.
  - Compute "today" using `APP_TIMEZONE` (default `Asia/Kolkata`).
- **Item naming (`src/lib/items/title.ts`)**: use `buildItemTitle` (`<Owner> · <Type> · ••<Last4>`, omitting missing segments). Suppress separate `••<Last4>` badges in lists/dashboard when the title already includes it.
- **LIC & Financial Year tracker (`src/lib/items/financial-year.ts`)**:
  - In the item form, show `amount`, `paymentFrequency`, and `lastPremiumDueDate` only for the **LIC** category.
  - For LIC policies, `expiry_date` is the **Maturity Date**; `last_premium_due_date` (nullable, between `issue_date` and `expiry_date`) stops recurring premium projections after that date, and maturity renders separately in its FY without adding a premium amount.
  - The reminder engine (`src/lib/reminders/compute.ts`) sends distinct reminders for both dates, deduplicated per `(item_id, member_id, expiry_date, days_before)`.
  - Member row order in the FY tracker is persisted via `members.sort_order` (`0006_member_sort_order.sql`) and `reorderMembersAction` (drag-and-drop pointer + Arrow Up/Down keyboard support).
- **UI & styling**:
  - Tailwind CSS v4 + shadcn/ui (`style: "base-nova"` on `@base-ui/react`, `lucide-react` icons).
  - Keep the bright cobalt/lime full-screen top-nav app shell (avoid dark/violet themes or cramped centered containers).
  - Show mutation feedback with the app's semantic toast notifications (`src/components/ui/toast.tsx`).
  - Keep toolbar buttons in fixed positions to prevent layout shift (disable inactive buttons such as Expand/Collapse/Current FY rather than hiding them).
  - Keep layouts mobile-first down to 360px width.
  - Category icons use `category-icon-picker.tsx` with validated kebab-case Lucide names; avoid substring collisions like matching `"Card"` to `"Car"` in icon/color presets.
- **OCR (`src/lib/ocr/`)**:
  - Keep parsers modular per document type (`driving-licence.ts`, `passport.ts`, `payment-card.ts`, `generic.ts`).
  - Support live `getUserMedia` capture (`camera-viewfinder.tsx`) alongside file upload.
  - Never auto-save OCR output; always let the user review/edit in `ItemFormDialog`. Exclude DOB, extract only `idLast4`, surface alternate dates as one-click chips, and fuzzy-match holder names to household `members`.
- **Notifications (`src/lib/notify/email.ts`)**:
  - Auto-selects Gmail SMTP (`nodemailer`, spaces stripped from `GMAIL_APP_PASSWORD`) when `GMAIL_USER` + `GMAIL_APP_PASSWORD` are set, else Resend; `EMAIL_PROVIDER=gmail|resend` overrides.
  - When using Gmail SMTP, ignore non-matching `EMAIL_FROM` (e.g., `onboarding@resend.dev`) and send from `Family Tracker <${GMAIL_USER}>`.
  - Always generate both plain-text and HTML-escaped email bodies. Send best-effort admin failure alerts when `failed > 0` or the cron route throws (never log recipient emails or ID digits).

## 5. Database, Caching & Next.js 16 Gotchas

- **Migrations**: `supabase/migrations/` (`0001_init.sql`–`0006_member_sort_order.sql`) are the schema source of truth. Follow plural `snake_case` tables, `<singular>_id` foreign keys, `timestamptz`, no quoted identifiers, and DB-level constraints.
- **Drizzle**: `src/db/schema.ts` mirrors migrations; `postgres` is pinned to 3.x (`^3.4.11`). Note that `drizzle-kit pull` can fail on `pg_get_constraintdef` over Supabase's transaction pooler — verify schema diffs carefully against SQL migrations.
- **Caching & invalidation**:
  - Household DB reads use `"use cache"` + `cacheLife("days")` + `HOUSEHOLD_CACHE_TAGS` (`src/lib/cache-tags.ts`: `household-items`, `household-members`, `household-categories`).
  - Every Server Action that mutates items, members, or categories **must** call `updateTag(...)` for affected tags (use `revalidateTag(tag, { expire: 0 })` in Route Handlers like `/auth/callback`).
  - `experimental.staleTimes` is `{ dynamic: 300, static: 300 }` in `next.config.ts` for instant client tab switching.
- **Next.js 16 runtime rules**:
  - Use `src/proxy.ts` (not deprecated `middleware.ts`).
  - With `cacheComponents: true` and `partialPrefetching: true`, call `await io()` before session lookup (`getCurrentMember()`), `await cookies()` before `getClientEnv()` in `createSupabaseServerClient()`, wrap dynamic `(app)` page content in `<Suspense>`, and avoid running runtime env/DB calls during static prerendering.
  - Use `supabase.auth.getClaims()` in `src/lib/supabase/proxy.ts` and memoized `getCurrentMember()` (`React.cache()`); keep `getUser()` in `/auth/callback`.
  - `public/sw.js` caches only in production (disabled in dev to avoid hydration mismatches), never caches redirected responses, and clears page caches when visiting `/login`.
  - `pnpm typecheck` runs `next typegen && tsc --noEmit`.
  - Node.js `>= 24.15` (Vitest 5 native `resolve.tsconfigPaths: true`, jsdom 31).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
