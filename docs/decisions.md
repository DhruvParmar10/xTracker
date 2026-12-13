# Architecture and Implementation Decisions

## Phase 0: Scaffold and tooling

1. **Moved Next.js `app/` into `src/app/`**: Matches the target repository layout in `PLAN.md` (`src/app`, `src/lib`, `src/db`, `src/components`) and updated `@/*` path alias in `tsconfig.json` to `./src/*`.
2. **Switched package manager from `npm` to `pnpm`**: Removed `package-lock.json` and generated `pnpm-lock.yaml` to align with `PLAN.md`.
3. **Typecheck runs `next typegen && tsc --noEmit`**: Next.js 16 generates global route helpers such as `LayoutProps<'/'>` in `.next/types/` and `.next/dev/types/`. Running `next typegen` before `tsc --noEmit` ensures `pnpm typecheck` succeeds on a clean clone (including CI) without requiring a prior `next build` or `next dev`.
4. **Vitest native `resolve.tsconfigPaths: true`**: Used Vite's built-in `tsconfigPaths` option instead of `vite-tsconfig-paths` (Vitest 5 / Vite 8 native support).
5. **Lazy/scoped Zod env validation (`src/lib/env.ts`)**: Core server env (`getServerEnv()`), client env (`getClientEnv()`), and deferred/script-only groups (`getWhatsAppEnv()`, `getOcrEnv()`, `getSeedEnv()`) are validated with Zod on demand rather than crashing module evaluation on `/`, so a clean clone can run `pnpm install && pnpm dev` without configuring external service secrets first. `DRY_RUN_NOTIFICATIONS` defaults to `true` outside production and must be set explicitly in production.
6. **CI Node.js version**: GitHub Actions runs on Node.js 24 LTS (`^24.15.0`) to match Vitest 5 and jsdom 31 engine requirements.
