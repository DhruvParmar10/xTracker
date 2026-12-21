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
- `GMAIL_USER` and `GMAIL_APP_PASSWORD` _(recommended without a custom domain — emails all owners & watchers for free)_
- `RESEND_API_KEY` and `EMAIL_FROM` _(alternative if using a verified Resend domain; `EMAIL_PROVIDER=gmail|resend` overrides auto-detection)_
- `APP_TIMEZONE=Asia/Kolkata`
- `DRY_RUN_NOTIFICATIONS=false` (once ready for real emails)
- `APP_URL` _(optional)_ — defaults to `VERCEL_PROJECT_PRODUCTION_URL` on Vercel for dashboard links in emails

### 2b. Enabling Live Emails (Gmail SMTP or Resend)

- **Gmail SMTP (no domain needed):** Enable 2-Step Verification on your Gmail account, create a 16-character **App Password** at https://myaccount.google.com/apppasswords, and set `GMAIL_USER` + `GMAIL_APP_PASSWORD` in `.env.local` and Vercel. Spaces in the App Password are stripped automatically, and you can send to every household member and watcher.
- **Resend:** Set `RESEND_API_KEY` and a verified `EMAIL_FROM`. _(Without a verified domain, `onboarding@resend.dev` can only deliver to your own Resend account email address.)_

1. Before flipping `DRY_RUN_NOTIFICATIONS=false`, remove any prior dry-run rows so real reminders aren't skipped by deduplication:
   ```sql
   DELETE FROM notification_logs WHERE provider_msg_id = 'dry-run';
   ```
2. Test the cron endpoint manually against local or production:
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" https://<your-vercel-domain>/api/cron/reminders
   ```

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
