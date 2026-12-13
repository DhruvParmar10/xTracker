# Architecture and Implementation Decisions

## Phase 0: Scaffold and tooling

1. **Moved Next.js `app/` into `src/app/`**: Matches the target repository layout in `PLAN.md` (`src/app`, `src/lib`, `src/db`, `src/components`) and updated `@/*` path alias in `tsconfig.json` to `./src/*`.
2. **Switched package manager from `npm` to `pnpm`**: Removed `package-lock.json` and generated `pnpm-lock.yaml` to align with `PLAN.md`.
3. **Typecheck runs `next typegen && tsc --noEmit`**: Next.js 16 generates global route helpers such as `LayoutProps<'/'>` in `.next/types/` and `.next/dev/types/`. Running `next typegen` before `tsc --noEmit` ensures `pnpm typecheck` succeeds on a clean clone (including CI) without requiring a prior `next build` or `next dev`.
4. **Vitest native `resolve.tsconfigPaths: true`**: Used Vite's built-in `tsconfigPaths` option instead of `vite-tsconfig-paths` (Vitest 5 / Vite 8 native support).
5. **Lazy/scoped Zod env validation (`src/lib/env.ts`)**: Core server env (`getServerEnv()`), client env (`getClientEnv()`), and deferred/script-only groups (`getWhatsAppEnv()`, `getOcrEnv()`, `getSeedEnv()`) are validated with Zod on demand rather than crashing module evaluation on `/`, so a clean clone can run `pnpm install && pnpm dev` without configuring external service secrets first. `DRY_RUN_NOTIFICATIONS` defaults to `true` outside production and must be set explicitly in production.
6. **CI Node.js version**: GitHub Actions runs on Node.js 24 LTS (`^24.15.0`) to match Vitest 5 and jsdom 31 engine requirements.

## Phase 1: Database and auth

1. **Single shared Supabase project**: Dev and production use the same Supabase project per project owner confirmation.
2. **Next.js 16 `src/proxy.ts` instead of `middleware.ts`**: Next.js 16 deprecates `middleware.ts` in favor of `proxy.ts`. `src/proxy.ts` refreshes Supabase SSR session cookies and redirects unauthenticated requests on `(app)` routes (`/dashboard`, `/items`, `/members`, `/categories`) to `/login`. Every `(app)` layout/page and admin route also enforces `requireMember()` / `requireAdmin()`.
3. **Drizzle schema generated via `drizzle-kit pull` with `usersInAuth`**: `src/db/schema.ts` was generated via `drizzle-kit pull` against `supabase/migrations/0001_init.sql` (using temporary PGlite introspection), with `usersInAuth = pgSchema("auth").table("users", ...)` added so the cross-schema foreign key `members.auth_user_id -> auth.users(id)` resolves in TypeScript.
4. **Dynamic `cookies()`, `io()`, and page-level `<Suspense>`**: With `cacheComponents: true` and `partialPrefetching: true`, Next.js 16 resolves `cookies()` during runtime prefetching and flags `Date.now()` inside third-party auth SDK calls (`supabase.auth.getUser()`), and requires a local `<Suspense>` boundary in each destination `(app)` page for instant client-side navigation between sibling routes. Calling `await io()` at the start of `getCurrentMember()`, `await cookies()` before `getClientEnv()` in `createSupabaseServerClient()`, and wrapping dynamic page content in `<Suspense>` inside each `(app)` page keeps all routes instant and error-free.
5. **Idempotent seed script (`scripts/seed.ts`)**: Inserts the 6 default categories with `onConflictDoNothing({ target: categories.name })` so admin-customized offsets are preserved on re-runs, and looks up `SEED_ADMIN_EMAIL` case-insensitively before inserting the initial admin member.
6. **Admin guard redirect target**: `requireAdmin()` redirects non-admin members to `/dashboard` in Server Components, while `requireAdminOrThrow()` throws `UnauthorizedError` / `ForbiddenError` for API routes and server actions.
7. **Supabase public key compatibility**: `clientEnvSchema` and `serverEnvSchema` accept either `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and Supabase SSR helpers export both `createSupabaseBrowserClient`/`createSupabaseServerClient` and `createClient`.
8. **Google OAuth + invited-only Gmail accounts**: Authentication uses Supabase Google OAuth (`signInWithOAuth({ provider: "google" })`) instead of email magic links. `memberFormSchema` and `resolveMemberSignIn` restrict logins to `@gmail.com` / `@googlemail.com` addresses present in the `members` table. Adding or allowing a member pre-registers their confirmed Gmail via `supabase.auth.admin.createUser({ email, email_confirm: true })` so Supabase automatic identity linking works without sending email OTPs.
9. **Postgres driver version**: Pinned `postgres` to `^3.4.11` (3.x) for compatibility with `drizzle-orm` and `drizzle-kit`. Note that `drizzle-kit@0.31.11` `pull` can fail on `pg_get_constraintdef` over Supabase's transaction pooler, so `supabase/migrations/0001_init.sql` remains the schema source of truth.

## Phase 2: Items, members and dashboard

1. **Default permissions**: Every signed-in household member can view, create, edit, renew, and archive all household items; only `admin` members can access `/members` and `/categories` or mutate members and categories (enforced in both pages and server actions via `requireMember()` and `requireAdmin()`).
2. **Optional member email when not inviting**: `members.email` is nullable in Postgres so household members who only receive WhatsApp alerts later (without logging in) can still be created, while inviting a member requires a valid email address.
3. **Member deletion vs editing**: Because `items.owner_member_id` has `on delete restrict`, members are managed by creation and editing (including disabling alerts) rather than hard deletion.
4. **Renewal validation**: Both Zod and Postgres (`renewals_new_expiry_after_old_check`) enforce `new_expiry > old_expiry`, and renewals update `items.expiry_date` and insert into `renewals` inside a single Drizzle transaction.
5. **Per-request auth caching and local JWT claims verification**: `src/lib/supabase/proxy.ts` and `getCurrentMember()` use `supabase.auth.getClaims()` (verifying asymmetric JWTs locally via cached JWKS rather than hitting `/auth/v1/user` over HTTPS on every request), and `getCurrentMember()` is wrapped in `React.cache()` so `(app)/layout.tsx` and child pages share a single lookup per render. `/auth/callback` still uses `getUser()` during sign-in.

## Phase 3: Reminder engine (email only)

1. **Upcoming vs expired boundary**: `computeDueReminders` applies the `o, o-1, o-2` upcoming grace window only when `daysLeft >= 0`. When `daysLeft < 0`, only weekly overdue reminders (`daysLeft % 7 === 0`) apply, preventing `-1` or `-2` days from triggering an `"upcoming"` notice.
2. **Dry-run logging in `notification_logs`**: When `DRY_RUN_NOTIFICATIONS=true`, `sendEmail()` logs the message to server console without calling Resend, and `runReminders()` records `status = 'sent'` with `provider_msg_id = 'dry-run'` in `notification_logs` so repeated local cron calls demonstrate duplicate suppression end-to-end.
3. **Optional Resend keys during dry-run**: `RESEND_API_KEY` and `EMAIL_FROM` are strictly required only when `DRY_RUN_NOTIFICATIONS=false`.
4. **Test reminder privacy**: The admin `"Send test reminder"` button sends exclusively to the currently signed-in admin's email and does not write a synthetic item row to `notification_logs`.

## Phase 5: PWA

1. **Minimal native Service Worker (`public/sw.js`) for Next.js 16 Turbopack compatibility**: Because Next.js 16 uses Turbopack in both `dev` and `build`, `public/sw.js` provides Cache-First static shell caching (`/_next/static/`, `/icons/`, `/images/`, `/manifest.webmanifest`) and Network-First caching of the last-viewed authenticated workspace pages (`/dashboard`, `/items`, `/members`, `/categories`) without adding webpack-only build plugins. Unauthenticated redirects are not cached (`!response.redirected`), and hitting `/login` clears the cached pages bucket for privacy on shared devices.
2. **Internal-only root redirect**: Because the app is internal-only, `/` redirects directly to `/dashboard` (or `/login` in `src/lib/supabase/proxy.ts` when unauthenticated), while `src/app/manifest.ts` sets `start_url: "/dashboard"` with `display: "standalone"`.
