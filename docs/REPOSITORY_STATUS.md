# Baseline verification — 29 November 2026

The initial commit imports an existing prototype. It does not represent a reconstructed development history or claim that all work happened on this date.

Verified in this session:
- Backend: 37 tests passed in 13.78 seconds. One Starlette/httpx deprecation warning remains. The sandbox runner stalled; the approved external runner completed.
- Frontend: 7 formatter tests passed. Production build/type checking verified separately in the session.
- Remote origin was reachable and returned no refs before the initial push.
- Local environment files, databases, dependencies, and build outputs are excluded from Git. Added Docker context exclusions because COPY backend/ could otherwise package local secrets and data.
- Added companion roadmap, chat record contract, and repository guidance. Chat is specification only.

Remaining work before a real-user release:
- Add Alembic migration scripts; startup currently creates tables directly.
- Review offline queue ownership on shared devices: its current storage key is global and logout does not clear it. Do not claim cross-account offline isolation is verified.
- Offline retries now retain entries on server errors, throttling, and unexpected errors. Permanent rejection still needs a visible recovery UI.
- Add browser workflow tests; current frontend tests cover formatting only.
- Verify a deployment, database restoration, mobile devices, and user feedback. No new deployment or user research was performed in this session.
- Implement the V3 parser/confirmation vertical slice only after these reliability gates.

Evidence is limited to the checks above; passing unit tests does not certify every product workflow. Original DOCX briefs remain historical source documents.

## Free PWA launch prep — 1 December 2026

- Change: sign-out and account deletion now clear the local offline expense queue and recent-category cache and the query cache. Sign-out first makes a best-effort sync of queued expenses. This closes the shared-device gap listed above; cross-account isolation has not been tested in a browser.
- Verified: backend 37 tests passed; frontend 7 tests passed; `npm run build` succeeded (PWA service worker generated, 15 precache entries).
- Not verified: Docker image build, hosted deployment, managed PostgreSQL, install on real Android/iOS devices.
- Still open for the free launch: Alembic migrations (tables are created at startup), a visible recovery UI for permanently rejected queued expenses, browser workflow tests, and the operations checklist in OPERATIONS.md (operator, support contact, backups).

## Email verification (one-time code) — 1 December 2026

- Added: with `CT_EMAIL_VERIFICATION=true`, registration creates an unverified account and emails a 6-digit code through the Brevo HTTPS API (SMTP is not used; Render's free tier is believed to block it). No session is issued until `/api/auth/verify-email` succeeds. Signing in to an unverified account re-sends a code. Codes are stored as HMACs, expire after 10 minutes, lock after 5 wrong tries, and resends wait 60 seconds. Flyway `V2` adds `users.email_verified_at` and `email_otps`; it marks any pre-existing users verified.
- Verified: backend 47 tests pass (9 cover the code flow with a stubbed mailer). Frontend build and 7 unit tests pass.
- Not verified: delivery through real Brevo, spam-folder behaviour, the screens in a browser, V2 on real PostgreSQL.
- Not implemented: password reset, field-level encryption of personal data (planned follow-up; the database relies on Neon's storage encryption and TLS).
- Local note: delete `backend/cashthenics.db` if a local server errors on the new column; local databases are not migrated.

## Pilot launch Phase 0 and pre-Neon checks — 1 December 2026

Run on the developer machine (Windows 11, Docker Desktop 4.101.0) against commit 26d86e4. Uncommitted frontend edits in the working tree were stashed for the test, build and image.
- Backend: 47 tests passed. Frontend: 7 tests passed; `npm run build` succeeded (15 precache entries).
- Docker: image built; `docker compose` run served `/api/health` ok and the web app (HTTP 200). With `CT_ENV=prod`, startup is refused without a strong `CT_JWT_SECRET`, and without `CT_BREVO_API_KEY`/`CT_MAIL_FROM` when verification is on.
- Flyway V1 and V2 applied successfully to a local PostgreSQL 17 container via `db/migrate.ps1`; `db/backup.ps1` produced a dump listing all tables.
- The production image (`CT_ENV=prod`, verification off) on that migrated PostgreSQL passed an API smoke test: two accounts; 2 expenses totalling 200.50; a retried `client_id` did not duplicate; the other account saw 0 expenses; export did not include the other account; deletion needed the password, blocked later sign-in and left the first account intact.
- Not verified: Neon, Render, Brevo delivery, the screens in a browser, phones, restore drill.

## Daily plan: daily limit and pockets — 2 December 2026

- Added an optional daily limit with a month-end buffer, per-category daily pockets that reset each day without carry-over, a `snacks` category, Flyway `V3__daily_plan.sql`, `GET/PUT /api/budget/daily-plan`, and the Money and Home UI. See [specs/DAILY_PLAN.md](specs/DAILY_PLAN.md) and decision 007.
- Before the change: backend 47 tests passed; frontend 7 tests passed; build succeeded. A separate, uncommitted scenario run for a ₹40/day snack user (full-month replay, salary day 25 rollover and snapshot, paise sums, category-limit alerts, live API run, tight/over/no-room states) passed 7 of 7.
- After the change: backend 58 tests passed (11 new); frontend 7 tests passed; `npm.cmd run build` succeeded.
- Not verified: the new screens in a browser or on a phone, V3 on PostgreSQL or Neon, user feedback.

## Pre-deploy checks for Render + Neon — 22 December 2026

Hosting decision: stay on the free Render web service + Neon PostgreSQL + Brevo, as in [PILOT_LAUNCH_PLAN.md](PILOT_LAUNCH_PLAN.md). Run on the developer machine (Docker 29.10.1) against the working tree that became the next commit.
- Backend: 58 tests passed. Frontend: 7 tests passed; `npm.cmd run build` succeeded (15 precache entries).
- Docker: production image built.
- Flyway V1, V2 and V3 applied successfully to a fresh local PostgreSQL 17.
- The production image (`CT_ENV=prod`, verification off) on that database passed an 8-check API smoke test: health; default and saved daily plan (limit 300.00, snacks pocket 40.00); a retried `client_id` created one expense; a second account saw the default plan and no expenses. The web app returned HTTP 200.
- Not verified: Neon, Render, Brevo delivery, the screens in a browser, phones, restore drill.

## First deployment: Render + Neon + Brevo — 23 December 2026

- Neon: project `cashthenics`, AWS Singapore, Postgres 18.7 (17 was selected in the form but 18 was created), free plan (1 GB). Flyway V1–V3 applied: all Success. First `db/backup.ps1` dump listed all 15 tables (46.9 KB). The developer machine's ISP resolver returned NXDOMAIN for Neon hosts, so the db scripts now pass `--dns 1.1.1.1` to Docker.
- Brevo: free plan (300 emails/day). Sender verified; API key restricted to transactional email.
- Render: free web service `cashthenics`, Singapore, from Blueprint at commit ee7b5af. URL https://cashthenics.onrender.com.
- Live checks: `/api/health` returned `{"status":"ok"}`; `/` returned 200 HTML and `/sw.js` 200; a login for an unknown address returned 401 (database reachable); `/api/expenses` without a session returned 401; `/api/docs` returned 404 in prod; HSTS header present.
- Not verified yet: Brevo code delivery to a real inbox, the Phase 4 smoke checklist, phones, restore drill.

## In-app install helper — 23 December 2026

- Added: `frontend/src/lib/install.ts` (install-mode detection and the captured `beforeinstallprompt`) and `components/InstallHelper.tsx` (dismissible card on Welcome and Home, permanent card in Settings). See decision 008.
- Before the change: the live site passed Chromium's install checks (headless and windowed Edge 159: service worker activated, no manifest errors, no installability errors; all icons 200). The Claude browser pane does not support service workers on any site, so it cannot be used to test installing.
- Verified: frontend 15 tests passed (8 new for detection: Android Chrome, Samsung Internet, Instagram, Facebook and web views, iPhone Safari and Chrome, iPad, desktop); `npm.cmd run build` succeeded. In a local run with Android phone emulation, the Welcome card appeared below the sign-up buttons, its help sheet showed the Android steps, hiding it persisted across a reload, and desktop showed no card.
- Not verified: the one-tap prompt, iPhone and in-app-browser screens, and "Open in Chrome" on real phones.
- 24 December 2026: installed on a real Android phone from the live site. The phone's own security scan listed Cashthenics as "From Google Play Store" (Chrome's WebAPK) and "secure to use". Still not verified on an iPhone or inside an in-app browser.

## Launch while the free server is asleep — 24 December 2026

- Problem (founder report): the installed app showed "can't reach Cashthenics" on the first open and worked on the second. Cause: after ~15 idle minutes Render's free service sleeps and needs 30–60 s to wake, but the launch session check gave up after 10 s.
- Change: at launch the session check waits up to 60 s and quietly retries 502/503 answers every 2 s while online; after 4 s the splash says "Waking up Cashthenics…". The reconnecting screen now appears only if the server is still unreachable after a minute (or the phone is offline).
- Verified: frontend 15 tests passed; build succeeded. A local proxy that answered 503 to every API call for the first 20 s: the app retried every 2 s, showed the waking message, and opened the Welcome screen at 20.2 s with no error screen.
- Not verified: a real Render cold start on a phone.

## Local run fixed — 24 December 2026

- Problem (founder report): the app did not work locally. Cause: the git-ignored `backend/.env` still had `CT_ENV=prod` and `CT_COOKIE_SECURE=true` from an earlier tunnel setup. Production mode never creates tables (Flyway owns the schema), so the local SQLite file stayed empty (0 bytes) and sign-up returned 500 "no such table: users".
- Change: the local `backend/.env` now uses `CT_ENV=dev` and `CT_COOKIE_SECURE=false`. `CT_ENV=prod` with a SQLite URL now refuses to start with a message saying what to change (`app/config.py`, 3 tests in `tests/test_config.py`).
- Verified: backend 61 tests passed. Locally on http://localhost:8000: sign-up through the screens, onboarding, Home dashboard, and still signed in after reloading on another page.

## Offline reading (spec R7) — 24 December 2026

- Added: React Query's cache (server responses only) is saved to IndexedDB through `@tanstack/react-query-persist-client` and restored at launch (`frontend/src/lib/persist.ts`). When online and signed in, the app tops up this copy on open, on reconnect and on return to the foreground: Home, budget, limits, daily plan, habits, goals, Wrapped index, and expenses plus Wrapped for the current and previous budget month. Without internet (or with the server unreachable after the launch wait), the app opens the normal screens from this copy instead of the reconnecting screen, and the banner says "You're offline · showing what was saved at <time>". It asks for persistent storage after sign-in; Settings shows last update, protection and space used. Sign-out, account deletion and an expired session delete the copy. The access token is never stored. Offline totals are the server's last numbers; nothing is recalculated on the phone.
- Bug found and fixed during testing: a 30-day `gcTime` overflows browser timers (~24.8-day limit), so unused queries were discarded at once and never saved. `gcTime` is now `Infinity`; the copy itself still expires after 30 days.
- Verified: frontend 18 tests passed (3 new); build succeeded. End-to-end in headless Edge 159 against the local app with the service worker active, 14/14: the copy was saved; offline launch opened Home with the saved expense and the offline label; Money listed the expense; Habits and Wrapped opened; reconnecting removed the banner; Settings showed the Offline section; sign-out removed the copy; an offline reload after sign-out showed no personal data. Persistent storage was not granted in headless mode.
- Not verified: a real Android phone in airplane mode, iPhone, persistent-storage grant on an installed app, months older than the previous budget month (shown only if opened while online).
- Unrelated finding: `npm audit --omit=dev` reports a high-severity advisory in `react-router` (open redirect and ReDoS); not addressed in this change.
- Follow-up fix, same day: screenshots for a LinkedIn post showed offline Home as "Couldn't load your month". Causes: React Query v5 starts "online" regardless of `navigator.onLine`, so refreshes failed instead of pausing; Home and Wrapped story showed the error screen whenever the latest refresh failed, even with saved data; and only `success` queries were saved, so each offline launch shrank the copy. Fixes: `onlineManager.setOnline(navigator.onLine)` at startup, error screens only when there is no data, and save every query that holds data. The earlier 14/14 run passed because it checked before failed retries landed. The end-to-end test now waits 12 s and reopens offline a second time: 17/17 passed (frontend 18 tests, build succeeded).
