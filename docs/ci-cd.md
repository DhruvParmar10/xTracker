# CI/CD and Production Deployment Guide

This repository separates everyday development (`main`) from production releases (`production`). Only pushes to the `production` branch deploy to Vercel Production.

## Branch Workflow

- **`main`**: Active development branch. Pushes and pull requests trigger [ci.yml](../.github/workflows/ci.yml) (`format:check`, `lint`, `typecheck`, `test`, `build`) without deploying.
- **`production`**: Deploy-only branch. Every push triggers [deploy-production.yml](../.github/workflows/deploy-production.yml), which re-runs verification and deploys directly to Vercel Production.
- Automatic Vercel Git webhook deploys are disabled via `"git": { "deploymentEnabled": false }` in [vercel.json](../vercel.json) so non-production branches never create stray preview deployments and `production` never double-deploys.

## One-Time Setup

### 1. Create and Link the Vercel Project

Run once from the repo root:

```bash
npx vercel login
npx vercel link
```

When prompted, link or create the Vercel project for `xTracker`. This generates a git-ignored `.vercel/project.json` containing:

- `orgId` -> use as `VERCEL_ORG_ID`
- `projectId` -> use as `VERCEL_PROJECT_ID`

### 2. Add GitHub Actions Secrets

In your GitHub repository, open **Settings -> Secrets and variables -> Actions** (or scope them to a `production` GitHub Environment for manual approval gates) and add:

- `VERCEL_TOKEN` — generated under Vercel **Account Settings -> Tokens**
- `VERCEL_ORG_ID` — `orgId` from `.vercel/project.json`
- `VERCEL_PROJECT_ID` — `projectId` from `.vercel/project.json`

### 3. Configure Vercel Production Environment Variables

In the Vercel project (**Settings -> Environment Variables** for **Production**), configure the variables from [`.env.example`](../.env.example):

- `DATABASE_URL` (use the Supabase transaction/session pooler URL)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (and/or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY`
- `CRON_SECRET` (random secret string; Vercel sends it automatically to `/api/cron/reminders`)
- `RESEND_API_KEY`
- `EMAIL_FROM`
- `APP_TIMEZONE=Asia/Kolkata`
- `DRY_RUN_NOTIFICATIONS=false` (once you are ready for live emails; keep `true` while smoke-testing)

### 4. Update Supabase & Google OAuth URLs

Once Vercel assigns your production URL (for example `https://xtracker.vercel.app`):

1. **Supabase Auth -> URL Configuration**:
   - Set **Site URL** to your production URL (or add both local and production under **Redirect URLs**).
   - Add `https://<your-vercel-domain>/auth/callback` to **Redirect URLs**.
2. **Google Cloud OAuth Client**:
   - Keep `https://<your-supabase-ref>.supabase.co/auth/v1/callback` in **Authorised redirect URIs**.

### 5. Protect the `production` Branch on GitHub (Recommended)

Under **Settings -> Branches -> Add branch protection rule** for `production`:

- Require a pull request before merging (promote from `main` -> `production`).
- Require status checks to pass (`CI / check`).
- Restrict direct pushes and disable force-pushes.

## Releasing to Production

When `main` is verified and ready to ship:

```bash
git checkout production
git merge --ff-only main
git push origin production
git checkout main
```

Or open a Pull Request on GitHub from `main` into `production`.
