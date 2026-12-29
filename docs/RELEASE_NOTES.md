# Release notes

Version numbers here are milestones (see [docs README](README.md)), not package versions. `main` is what runs on https://cashthenics.onrender.com; Render deploys every push to `main`. Details and test evidence for each item are in [V1_1.md](V1_1.md) and [REPOSITORY_STATUS.md](REPOSITORY_STATUS.md).

---

## v1.1 — on `dev`, not released

Written 28 December 2026, updated 30 December 2026 with password reset. Compares `dev` with `main` at `8a72d64`. `dev` has commits that `main` does not; `main` has none that `dev` lacks, so a merge has no conflicts to resolve.

### New for users

1. **Credits (extra money received).** Money → Credits records money that came in besides salary: bonus, gift, refund, freelance, cashback, interest or other, with an optional note. Credits are added to the salary-cycle budget, so "safe to spend today" and savings room include them. A wrong credit is removed and entered again. Credits need an internet connection; they are not queued offline.
2. **Starting between paydays.** On first setup on a day that isn't payday, you choose: enter one total already spent since payday, enter the balance still available, or start with the full budget. The choice is a one-time adjustment that ends at the next payday.
3. **Action button (+) and action wheel.** Tapping + opens a wheel with Expense, Credit, Habits and Savings. Each opens a second wheel of shortcuts (for example Food, Travel, Snacks), then a money keypad with date and note. Habit shortcuts log immediately with Undo; money entries need Save. Holding + and sliding works as one gesture. Back returns one level without losing what was typed, and switching between actions keeps each draft.
4. **Add expense on Home.** A card under the budget lets you type an amount, tap a category and Save without opening the wheel. "More options" opens the full form for another date or a note.
5. **Action button settings (Profile → Action button).** Choose what a single tap does, which actions appear and in what order, which shortcuts sit on each action, the amount each habit tap adds (for example 1 glass of water, 10 minutes of reading), and vibration. Every change saves instantly on this phone. These settings are stored per device and do not sync between phones.
6. **Refunds setting.** Profile → Refunds: **Reduce expenses** (default) nets refunds against spending in the period they arrive; **Count as income** shows them as credit. Both give the same balance, daily amount and savings room. Original purchases are never edited.
7. **Profile tab.** Profile replaces Wrapped in the bottom bar. Wrapped and past recaps open from Profile, and Home shows a "Wrapped so far" card from the 26th to the last day of each month.
8. **Forgot password.** Sign in → "Forgot password?" emails a 6-digit code (same rules as sign-up codes: 10 minutes, 5 wrong tries, one new code a minute). Entering it with a new password signs you in and signs you out on every other device. The first step answers the same way whether or not the email has an account.

### Fixed

- **Save could be hidden on short phone screens.** With a phone browser's bars showing, Save sat below the visible area on the add/edit sheet (about 250px below on a 360×520 view) and on the wheel keypad. It is now pinned to the bottom of both, and the on-screen keyboard shrinks the page so Save stays above it. The add/edit sheet issue also exists on `main`.
- **Action button settings looked broken.** Changes waited for a "Save layout" button far down the page, and the preview highlighted a slice that looked like a selection. Settings now save instantly and the preview has no highlight.
- **₹0 on Home right after setup**, caused by loading the dashboard before setup finished.
- **Paise were dropped** in the dashboard and the expense-saved message; amounts now keep them.
- **The quick-add menu closed** when the finger was lifted after a long press.
- **The expense confirmation covered habit controls**, and **pages kept the previous page's scroll position**.
- **Profile showed a "Done" button** even though it is now a tab.

### Behind the scenes

- **Database migrations V4–V8** (Flyway, run in order after V3):
  - V4 adds `credits`.
  - V5 adds `budget_openings`, one starting adjustment per user.
  - V6 adds credit notes, plus a retry key on savings contributions so a repeated save can't be counted twice.
  - V7 adds `profiles.refunds_reduce_spending`, defaulting to true for existing and new accounts.
  - V8 adds `email_otps.purpose`, so a sign-up code can't reset a password and a reset code can't confirm sign-up. Existing codes count as sign-up codes.
- **New API endpoints:**
  - `POST /api/auth/forgot-password` and `POST /api/auth/reset-password`
  - `GET/POST /api/credits`
  - `DELETE /api/credits/{id}`
  - `POST /api/me/budget-preview`
- **One shared helper** (`frontend/src/lib/expenses.ts`) saves new expenses from both the Home card and the add sheet, so the duplicate-safe `client_id` and offline queueing behave the same everywhere.
- **Phone-size browser checks** in `.qa`:
  - `test.cjs`: a full mobile walk-through.
  - `add-screens.mjs`: Save visible at five screen sizes.
  - `migrations.mjs`: migration check.

### Verified on `dev`

- Backend 71 tests and frontend 33 tests passed; the production build succeeded (28 December 2026).
- **Budget arithmetic** checked end to end, including credits, savings above the target, deficits and removing a credit. The table is in [V1_1.md](V1_1.md).
- **Mobile walk-through** (`.qa/test.cjs`) passed at 320, 360 and 390 widths against a local PostgreSQL 17 server.
- **`.qa/add-screens.mjs`** passed 15/15 on three consecutive runs.
- **Home card offline:** an expense saved without a connection stayed on the device and synced once on reconnect.

### Not verified yet: do before merging to `main`

1. **Back up Neon** (`.\db\backup.ps1`), then **apply V4–V8** with `.\db\migrate.ps1` and confirm all five show Success. Merging deploys the new code at once, and it expects these tables.
2. **Test on a real Android phone and, if possible, an iPhone:** the wheel gestures, vibration, the Home card with the on-screen keyboard, and Save on short screens.
3. **Switch the refund setting on PostgreSQL** and confirm the balance doesn't change.
4. **Run a live Flyway upgrade** of an existing database (so far V4–V8 were checked on fresh local databases).
5. **Request a real reset code** on the live site and check it arrives (and whether it lands in spam).
6. **Accept these limits, or note them:**
   - Action button settings don't sync between devices.
   - Credits can't be added offline.
   - Refunds aren't linked to the purchase they refund.
   - After a reset, other devices can keep working for up to 15 minutes, until their short-lived access token expires. Their sessions can't be renewed.

---

## v1.0 — on `main`, live since 23 December 2026

The first deployed version: free Render web service and Neon PostgreSQL (Singapore), with Brevo for sign-up codes.

- Email-code sign-up and sign-in; data export and account deletion.
- Expenses with categories, editing and undo; budgets that follow the salary date; category limits and alerts; an optional daily limit with daily pockets.
- Habits with streaks; savings goals; monthly and yearly Wrapped.
- Installable from the browser, with an in-app install guide for each phone type.
- Works offline: expenses added offline sync later, and the last saved screens open without internet ("You're offline · showing what was saved at…").
- Waits up to a minute for the free server to wake instead of showing an error.
- Savings above the monthly target are allowed only while money remains (`8a72d64`).
