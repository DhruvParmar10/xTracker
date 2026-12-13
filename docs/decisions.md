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
4. **Dynamic `cookies()` and `io()` in `getCurrentMember()`**: With `cacheComponents: true` and `partialPrefetching: true`, Next.js 16 resolves `cookies()` during runtime prefetching and flags `Date.now()` inside third-party auth SDK calls (`supabase.auth.getUser()`). Calling `await io()` (from `next/cache`) at the start of `getCurrentMember()` and `await cookies()` before `getClientEnv()` in `createSupabaseServerClient()` keeps authenticated `(app)` routes streaming behind `<Suspense>` without prerender errors.
5. **Idempotent seed script (`scripts/seed.ts`)**: Inserts the 6 default categories with `onConflictDoNothing({ target: categories.name })` so admin-customized offsets are preserved on re-runs, and looks up `SEED_ADMIN_EMAIL` case-insensitively before inserting the initial admin member.
6. **Admin guard redirect target**: `requireAdmin()` redirects non-admin members to `/dashboard` in Server Components, while `requireAdminOrThrow()` throws `UnauthorizedError` / `ForbiddenError` for API routes and server actions.
7. **Supabase public key compatibility**: `clientEnvSchema` and `serverEnvSchema` accept either `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and Supabase SSR helpers export both `createSupabaseBrowserClient`/`createSupabaseServerClient` and `createClient`.
8. **Postgres driver version**: Pinned `postgres` to `^3.4.11` (3.x) for compatibility with `drizzle-orm` and `drizzle-kit`. Note that `drizzle-kit@0.31.11` `pull` can fail on `pg_get_constraintdef` over Supabase's transaction pooler, so `supabase/migrations/0001_init.sql` remains the schema source of truth.
