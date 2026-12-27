<div align="center">

# PocketTracker

**A sleek, mobile-first, local-first personal finance & utilities workspace.**

Track bank balances, savings funds, expenses, salary allocations, money lent, daily allowances, and shared electricity billing — right in your browser with **zero login required**, or connect **Neon Postgres + Google Sign-In** for optional cloud sync across devices.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?style=flat-square&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=flat-square)](./LICENSE)

</div>

---

## Screenshots

### Desktop — Overview Bento Dashboard (`1440px`)
![PocketTracker Desktop Overview](docs/screenshots/desktop-overview.png)

### Mobile — Responsive Workspace & Bottom Navigation (`390px`)
<p align="center">
  <img src="docs/screenshots/mobile-overview-v2.png" alt="PocketTracker Mobile Overview" width="320" />
</p>

---

## Key Features

### 1. Local-First by Default (Zero Setup)
- **Instant access:** Open the app and start tracking immediately—no account, no database, and no API keys required.
- **Browser persistence:** Data is saved automatically in `localStorage`.
- **Clean onboarding:** Starts with an empty workspace plus a one-click **"Load sample data"** (and **"Clear local data"**) toggle so you can explore every module before adding your own numbers.

### 2. Optional Cloud Sync (Neon Postgres + Google Sign-In)
- Built with **Better Auth** + **Prisma 7 (`@prisma/adapter-pg`)** targeting **Neon Postgres** (serverless Postgres with no 7-day inactivity pausing).
- When `DATABASE_URL` and Google OAuth credentials are configured, users can optionally sign in with Google to sync all 6 modules to the cloud; without those env vars, the app stays 100% in Local Browser Mode.

### 3. Six Integrated Finance & Utility Modules
| Module | What it tracks |
| :--- | :--- |
| **Overview** | Total Tracked Position, 6M/12M Cashflow Trend chart, savings fund progress bars, and recent activity feed. |
| **Funds & Cash** | Bank balances with edit history, manual & linked expenses, named savings funds, deposits/withdrawals, and Bin. |
| **Salary & Budget** | Income records, per-record allocations (Savings, Loan, Internet, Electricity, Allowance, Others), recurring defaults, savings goals, and Bin. |
| **Money Lent** | Active & completed loans (`To Others` / `To Self`), optional Funds balance linking, payment/interest ledger drawer, and Bin. |
| **Allowance** | Daily/periodic allowance spending log and quick summaries. |
| **Electricity** | Multi-property shared utility billing, billing periods, per-tenant cumulative kWh meter reading editing with automatic usage/loss/bill recalculation, and payment tracking. |

### 4. Mobile-First & Installable PWA
- **Responsive across all viewports:** Tested at `375px` (mobile), `768px` (tablet), and `1440px` (desktop) with zero horizontal overflow.
- **Native-feeling mobile UX:** Fixed bottom navigation bar, bottom-sheet modals/drawers, custom `<select>` controls, and paginated tables (`Show 5 / 10 / 25 / 50 / 100`, default `5`).
- **PWA ready:** Ships with `manifest.webmanifest` (`display: "standalone"`) and `192×192` / `512×512` PNG icons for fullscreen home-screen installation on Android and iOS.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router, Turbopack, Server Actions, Proxy Middleware) |
| **UI & Styling** | React 19, TypeScript 5, Tailwind CSS 4, Dark-first theme (`#09090b`) |
| **Local Storage** | Browser `localStorage` (`src/lib/local-store.ts`) |
| **Cloud Database (Optional)** | Neon Postgres + Prisma 7 (`@prisma/adapter-pg`, `pg`) |
| **Authentication (Optional)** | Better Auth (`better-auth`) with Google OAuth |
| **Testing** | Vitest (`20` test suites / `128` tests) |

---

## Quick Start

### Option A: Local Browser Mode (No Database Needed)
```bash
git clone https://github.com/nvs581/PocketTracker.git
cd PocketTracker
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) — PocketTracker will run immediately in Local Browser Mode.

### Option B: Enable Optional Cloud Sync (Neon Postgres + Google Sign-In)
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in your environment variables:
   ```env
   DATABASE_URL="postgresql://..."
   BETTER_AUTH_SECRET="your-32-char-random-secret"
   BETTER_AUTH_URL="http://localhost:3000"
   GOOGLE_CLIENT_ID="your-google-client-id"
   GOOGLE_CLIENT_SECRET="your-google-client-secret"
   ```
   > **Google OAuth Redirect URI:** Add `<YOUR_APP_URL>/api/auth/callback/google` in Google Cloud Console → APIs & Services → Credentials.
3. Push the Prisma schema to Neon:
   ```bash
   npx prisma db push
   ```
4. Start the app:
   ```bash
   npm run dev
   ```

---

## Scripts

```bash
npm run dev       # Start local development server
npm run build     # Run schema gate + optimized Next.js production build
npm run start     # Start production server
npm run test      # Run Vitest unit & parity test suite (128 tests)
npm run lint      # Run ESLint
```

---

## Project Structure

```text
├── prisma/
│   └── schema.prisma              # Postgres schema (Better Auth + 26 finance/utility models)
├── public/
│   ├── icon-192.png               # PWA icon (192x192)
│   └── icon-512.png               # PWA icon (512x512, maskable)
├── src/
│   ├── app/
│   │   ├── page.tsx               # Root server entry (Cloud mode if signed in, Local mode by default)
│   │   ├── manifest.ts            # PWA Web App Manifest
│   │   ├── (auth)/login/          # Optional Google Sign-In page
│   │   ├── api/auth/[...all]/     # Better Auth route handler
│   │   ├── api/v2/staging/        # Authenticated REST endpoints for cloud sync
│   │   ├── v3/                    # PocketTracker shell, Overview bento, and dark-first theme
│   │   └── v2-demo/               # Interactive module views & pagination
│   ├── lib/
│   │   ├── better-auth.ts         # Better Auth server configuration
│   │   ├── auth-client.ts         # Better Auth React client
│   │   ├── local-store.ts         # Browser localStorage persistence & sample data loader
│   │   ├── prisma.ts              # PrismaPg client (safe fallback when DATABASE_URL is unset)
│   │   └── session.ts             # Session resolution to app User row
│   └── proxy.ts                   # Legacy route redirects to /
└── docs/screenshots/              # Desktop & mobile showcase screenshots
```

---

## Installing as a Mobile App (PWA)

1. Open your deployed PocketTracker URL in **Chrome** (Android) or **Safari** (iOS).
2. Tap **Install app** (Android) or **Share → Add to Home Screen** (iOS).
3. Launch from your home screen for a clean, fullscreen app experience.

---

## License

Licensed under the [MIT License](./LICENSE).
