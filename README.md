# Family Expiry Tracker (`x_tracker`)

A household web app (installable PWA) for tracking expiring documents, policies, licences, and subscriptions, with automated reminder notifications.

See [PLAN.md](./PLAN.md) for the full build plan and [docs/decisions.md](./docs/decisions.md) for recorded assumptions.

## Prerequisites

- Node.js `>= 24.15`
- `pnpm`

## Local setup

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

- `pnpm dev` — start the Next.js development server
- `pnpm build` — build for production
- `pnpm lint` — run ESLint
- `pnpm typecheck` — generate Next.js route types and run `tsc --noEmit`
- `pnpm test` — run Vitest unit tests once
- `pnpm format` / `pnpm format:check` — format or check formatting with Prettier
