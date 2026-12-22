# Daily plan: daily limit and daily pockets

Status: implemented 2 December 2026 (uncommitted at the time of writing). Decision [007](../decisions/README.md).

## Why

The automatic daily share divides what's left of the month by the days left, so unspent money raises every later day. Some people budget differently. Founder observation (2 December 2026, not user research): a person who spends at most ₹40 on snacks each day and doesn't carry an unspent ₹40 over to the next day. The app should do that arithmetic for them instead of leaving it to mental maths.

## Rules

All arithmetic runs in the backend (`services/budget.py`, `budget_status`) with `Decimal` values rounded half-up to paise. Month boundaries still follow the salary day.

- **Automatic share** (unchanged): `auto_allowance = max(spendable − spent before today, 0) ÷ days left including today`.
- **Daily limit** (optional, `0` = off). Today's amount is `min(daily_limit, auto_allowance)`, so the app never shows more than the month can afford.
- **Buffer** (only with a limit): `max(spendable − spent before today − daily_limit × days left including today, 0)`. This is what would be left at month end if every remaining day used the full limit. Money unspent today raises the buffer, not tomorrow's amount. Overspending reduces the buffer first; once it reaches 0, the daily amount falls to the automatic share.
- **Daily pocket**: a fixed amount for one category (for example Snacks & chai ₹40). Every day it starts at its full amount, whatever happened before.
  - `left = daily_amount − today's spending in that category` (negative means over).
  - `pocket_held` = the sum of the positive `left` values.
  - `free_left_today = left_today − pocket_held`. Overspending a pocket comes out of today's free money.
  - With a limit, unspent pocket money goes to the buffer. Without a limit it spreads across later days like any other unspent money, but the pocket itself still resets to its amount.
- Pockets never create expenses. "Log ₹40" opens the add sheet already filled in; nothing is saved until the user taps Save.
- Month states (`ok` / `tight` / `over` / `no_room`), category limits, alerts and snapshots are unchanged. Snapshots don't store the daily plan.

## Data and API

- `profiles.daily_limit NUMERIC(12,2) NOT NULL DEFAULT 0`. The column is written only by the daily-plan endpoint, so saving the profile form never resets it.
- `daily_pockets(id, user_id, category, daily_amount, position, created_at)`, unique per `(user_id, category)`, cascade-deleted with the user, and included in export and deletion through `USER_TABLES`.
- Flyway `V3__daily_plan.sql`.
- New category `snacks` ("Snacks & chai").
- `GET /api/budget/daily-plan` returns `{daily_limit, pockets: [{category, daily_amount}]}`.
- `PUT /api/budget/daily-plan` replaces the whole plan, scoped to the signed-in user. It returns 422 for:
  - a negative limit,
  - a pocket amount that isn't positive or has more than 2 decimals,
  - an unknown category,
  - a duplicate category,
  - more than 6 pockets,
  - pockets that add up to more than a non-zero limit.
- `GET /api/budget/current` and `/api/dashboard` `budget` add these fields: `auto_allowance`, `daily_limit`, `buffer`, `pockets[{category, daily_amount, spent_today, left}]`, `pocket_held`, `free_left_today`. `daily_allowance` and `left_today` keep their meaning: today's amount, now capped by the limit when one is set.

## UI

- **Money → Budget & goals → Daily plan**: a card plus an edit sheet. The sheet has a limit field and pocket rows (category, amount, remove), and shows a hint comparing limit × days with the month's free money.
- **Home budget card**: one row per pocket with a "Log ₹X" button, a "₹X kept for pockets · ₹Y free" line, and a buffer line when a limit is set.

## Out of scope

Automatically logged recurring expenses (still deferred), pocket history and streaks, weekly pockets, moving the buffer into a goal, and reminders.

## Acceptance checklist

- [x] With no plan, every existing figure is unchanged (existing budget tests pass).
- [x] With a limit, today's amount stays at the limit and unspent money goes to the buffer (30-day replay test).
- [x] A limit above what the month allows shows the lower automatic share with a 0 buffer.
- [x] A pocket resets each day without carry-over; overspending shows as negative `left`; deleted and other-day expenses are ignored.
- [x] Validation rejects bad plans without partial saves; profile saves keep the limit.
- [x] Ownership: one user's plan is invisible to another and unaffected by them; export includes it; account deletion removes it; unauthenticated requests get 401.
- [ ] Screens checked in a browser and on a phone.
- [ ] Flyway V3 applied to real PostgreSQL or Neon.

## Verification (2 December 2026, Windows dev machine)

- Backend: 58 tests passed, including 11 new ones in `tests/test_daily_plan.py` and the Flyway coverage check against V3.
- Frontend: 7 tests passed; `npm.cmd run build` (type check + Vite + PWA) succeeded.
- Not verified: the screens in a browser or on a phone, V3 on PostgreSQL, user feedback.
- Local note: an existing `backend/cashthenics.db` lacks the new column, because startup `create_all` doesn't alter tables. Delete it, or apply V3, before running locally.
