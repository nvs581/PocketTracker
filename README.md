# PocketTracker

A mobile-first, local-first personal finance workspace for tracking **Funds & Cash**, **Salary & Budget**, **Money Lent**, **Allowance**, and **Shared Electricity Billing**.

## Highlights

- **No Login Required (Local-First):** Works immediately out of the box with browser `localStorage` persistence—starts clean with a one-click **"Load sample data"** option.
- **Optional Cloud Sync:** Connect **Neon Postgres** + **Better Auth (Google Sign-In)** to sync your ledger across devices without database pausing.
- **Mobile-First & Installable PWA:** Sleek dark-first UI, responsive across mobile (`375px`), tablet (`768px`), and desktop (`1440px`), with bottom navigation on mobile and a flush sidebar on desktop.

## Tech Stack

- **Framework:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **Database (Optional):** Neon Postgres + Prisma 7 (`@prisma/adapter-pg`)
- **Auth (Optional):** Better Auth with Google OAuth

## Quick Start (Local Browser Mode)

```bash
npm install
npm run dev
```

Open `http://localhost:3000` — no database or API keys required.

## Optional Cloud Sync (Neon Postgres + Google Sign-In)

1. Copy `.env.example` to `.env` and fill in:
   - `DATABASE_URL` (Neon Postgres connection string)
   - `BETTER_AUTH_SECRET` (random 32+ char string)
   - `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` (Google Cloud OAuth 2.0 credentials with callback `<your-url>/api/auth/callback/google`)
2. Push the Prisma schema to Neon:
   ```bash
   npx prisma db push
   ```
3. Start the app (`npm run dev`) or deploy to Vercel.

## License

MIT
