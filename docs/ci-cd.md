# CI/CD and Production Deployment Guide

This repository separates everyday development (`main`) from production releases (`production`) using **GitHub Actions for CI** and **Vercel's native Git integration for CD**.

## How It Works

- **`main` (development)**: Pushes and pull requests run [ci.yml](../.github/workflows/ci.yml) (`format:check`, `lint`, `typecheck`, `test`, `build`). Vercel **skips** deployments on `main` and all other branches (`"*": false` in [vercel.json](../vercel.json)).
- **`production` (deploy-only)**: Pushing or merging into `production` passes CI and triggers **Vercel's built-in automatic deployment** (`"production": true` in [vercel.json](../vercel.json)).

No GitHub Actions Vercel secrets (`VERCEL_TOKEN`, etc.) are needed.

## One-Time Vercel & Supabase Setup

### 1. Set the Production Branch in Vercel

1. Open your project in **Vercel Dashboard -> Settings -> Environments**.
2. Open **Production** -> **Branch Tracking**.
3. Change the tracked branch from `main` to **`production`** and click **Save**.

### 2. Configure Production Environment Variables in Vercel

Under **Vercel Dashboard -> Settings -> Environment Variables** (for **Production**), add the variables from [`.env.example`](../.env.example):

- `DATABASE_URL` (Supabase pooled connection string)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (and/or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY`
- `CRON_SECRET` (used by Vercel Cron for `/api/cron/reminders`)
- `RESEND_API_KEY`
- `EMAIL_FROM`
- `APP_TIMEZONE=Asia/Kolkata`
- `DRY_RUN_NOTIFICATIONS=false` (once ready for real emails)

### 3. Update Supabase Auth URLs

In **Supabase Dashboard -> Authentication -> URL Configuration**:

- Set **Site URL** to `https://<your-vercel-domain>`
- Add these to **Redirect URLs**:
  - `https://<your-vercel-domain>/auth/callback`
  - `https://<your-vercel-domain>/**`
  - `http://localhost:3000/auth/callback`

### 4. Protect `production` on GitHub (Recommended)

In **GitHub Repository Settings -> Branches -> Add branch protection rule** for `production`:

- Require a pull request before merging (`main` -> `production`).
- Require status check `CI / check` to pass before merging.
- Disable force-pushes.

## Promoting a Release

```bash
git checkout production
git merge --ff-only main
git push origin production
git checkout main
```
