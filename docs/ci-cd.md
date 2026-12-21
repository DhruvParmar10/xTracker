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
- `APP_URL` _(optional)_ — defaults to `VERCEL_PROJECT_PRODUCTION_URL` on Vercel for dashboard links in emails

### 2b. Enabling Live Resend Emails

1. Before flipping `DRY_RUN_NOTIFICATIONS=false`, remove any prior dry-run rows so real reminders aren't skipped by deduplication:
   ```sql
   DELETE FROM notification_logs WHERE provider_msg_id = 'dry-run';
   ```
2. Trigger a manual test via the **Send test reminder** button on `/dashboard` (admin only).
3. Test the cron endpoint manually against local or production:
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" https://<your-vercel-domain>/api/cron/reminders
   ```
   _(If you use Resend's `onboarding@resend.dev` sender before verifying a domain, Resend will only deliver to your own Resend account email address.)_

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
