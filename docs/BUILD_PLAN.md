# Cashthenics Build Plan

This file describes the original implementation baseline. For the current product direction and upcoming releases, see [Companion roadmap](COMPANION_ROADMAP.md) and [Chat records specification](CHAT_RECORDS_SPEC.md). Historical completion claims below must be distinguished from fresh verification.

Android-first, mobile-first web app (installable PWA). The dashboard and Wrapped (monthly and yearly) are the headline experiences. This plan adapts the roadmap in `docs/PGPal/` to those decisions.

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Platform | Installable PWA, designed at 360px, tested on Android Chrome | One codebase, no store barrier; Play Store wrap (TWA) later |
| Frontend | React + Vite + TypeScript + Tailwind, TanStack Query, Recharts | As in the roadmap |
| Backend | FastAPI + SQLAlchemy 2.0 + Pydantic v2 | As in the roadmap; Python carries the later AI work |
| Database | SQLite now, PostgreSQL via `DATABASE_URL` for production | Zero setup locally, same models in production |
| Hosting | One service: FastAPI serves the built frontend under the same origin | No CORS, refresh cookie stays first-party, one deploy (Render/Railway, Docker) |
| Auth | Email + password (argon2), 15-min access JWT in memory, 30-day refresh token in an httpOnly cookie, stored hashed on the server | Matches spec 01; logout really invalidates |
| Money | `Numeric(12,2)` in the database, `Decimal` in Python, strings over JSON | Exact totals (spec 02) |
| All maths | Backend only, one module per domain, reused by every screen | Dashboard, budget, and Wrapped can never disagree |

## Build phases

Each phase ends in something runnable.

| Phase | Scope | Spec |
|---|---|---|
| 1. Foundation | Repo layout, FastAPI `/api/health`, Vite app, dev proxy, single-origin serving | V0 |
| 2. Accounts | Register (with age and policy consent), login, refresh, logout, profile and onboarding | 01, 11 |
| 3. Money | Expenses CRUD with undo and idempotent save, PG categories, budget month from salary day, safe-to-spend | 02, 03 |
| 4. Habits | Presets and custom habits, auto-saving check-in, streaks with day-end hour, weekly score, archive | 04 |
| 5. Goals and limits | Savings goals with contributions and projected date, category limits with one-time 70%/100% alerts, month snapshots | 03 |
| 6. Dashboard | One aggregated call, max seven cards, first-run checklist, Indian digit grouping | 05 |
| 7. Wrapped | Monthly (including month-so-far) and yearly recap as full-screen story cards, rule-based spending personality, share as image with amounts hidden by default | new |
| 8. Privacy | Export everything as JSON, delete account with password, plain-language privacy page | 11 |
| 9. PWA and polish | Manifest, service worker, offline expense queue, dark mode, haptics, reduced motion | V7 |
| 10. Quality | pytest for isolation, money maths, month boundaries, streaks, Wrapped; CI workflow; Dockerfile; deploy notes | all |

## User comfort rules

These apply to every screen.

- Adding an expense takes under 10 seconds: the amount gets focus with a numeric keypad, category chips put the last used first, and Save is in the thumb zone.
- No Save button on check-ins: every tap saves.
- Undo instead of "are you sure" for deletes.
- Never red until actually over budget. Copy is supportive and never shames.
- Touch targets at least 48px, bottom navigation, and a floating add button on every screen.
- Works on slow or no network: expenses queue offline and sync when the connection returns, and double taps never duplicate.
- Amounts use ₹ and Indian grouping (1,25,000).
- Light and dark themes follow the phone, and motion respects "reduce motion".
- Empty states always say what to do next.
- Share cards hide exact amounts unless the user turns them on.

## Status (2026-11-24)

Phases 1 to 10 are built, and 37 backend and 7 frontend tests pass. The app was checked at Android phone size (393px) in light and dark mode. The table lists what is still open from the V1/V2 exit checklists.

| Item | State |
|---|---|
| Two accounts can't see each other's data (tested) | Done |
| Budget figures computed in the backend from real data | Done |
| Tests in CI | Workflow written; runs once the repo is pushed to GitHub |
| Deployed, and 2 to 3 friends use it for a week | **Next:** deploy, then hand out to testers |
| Streak logic tests (missed days, timezone) | Done |
| Mobile layout on a real phone | **Next:** test on 2 to 3 real Android phones, including a budget one |
| Alembic migrations | **Next:** before the first production schema change |
| Password reset by email | Not started (spec 01 "Later") |

## Deferred

These stay deferred, per the roadmap. AI features (V3 to V5), notifications and bots (V6), Google sign-in, password reset email, recurring expenses, and Play Store wrapping. (The daily limit and daily pockets added on 2 December 2026 don't create expenses; see decision 007.)
