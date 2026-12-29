# Release notes

Version numbers here are milestones (see [docs README](README.md)), not package versions. `main` is what runs on https://cashthenics.onrender.com; Render deploys every push to `main`. Details and test evidence for each item are in [V1_1.md](V1_1.md), [EMAIL_UPDATES.md](EMAIL_UPDATES.md), [db/README.md](../db/README.md) and [REPOSITORY_STATUS.md](REPOSITORY_STATUS.md).

Where things stand on 30 December 2026, after the v1.2 release:

| Branch | Version | Database |
| --- | --- | --- |
| `main` at `2aab4f4`, live | v1.2 | Neon at V9 (applied 30 December 2026) |
| `dev` | same as `main` | same |

---

## v1.2 — on `main`, live since 30 December 2026

Released 30 December 2026 as a fast-forward of `main` from `c85e7c7` to `2aab4f4` (the password reset commits).

### New for users

- **Forgot password.** Sign in → "Forgot password?" emails a 6-digit code. It uses the same rules as sign-up codes: valid for 10 minutes, locked after 5 wrong tries, and one new code a minute. Entering the code with a new password signs you in here and signs you out on every other device. The first step answers the same way whether or not the email has an account, and the email goes out after the reply, so the screen can't be used to find out who has an account.

### Behind the scenes

- **Migration V9** (`V9__otp_purpose.sql`) adds `email_otps.purpose`, so a sign-up code can't reset a password and a reset code can't confirm sign-up. Existing codes count as sign-up codes.
- **New API endpoints:** `POST /api/auth/forgot-password` and `POST /api/auth/reset-password`.

### Verified on `dev`

- 12 new backend tests: unknown email, correct code, single use, wrong-code lockout, expired code, other devices signed out, short password keeps the code, codes kept to their purpose, unverified email confirmed, rate limit. Backend 89 and frontend 36 tests passed; the build succeeded.
- Browser walk-through at phone size on the Wi-Fi demo: a wrong code was rejected, the right code signed in, then the old password failed and the new one worked.

### Release steps taken (30 December 2026)

1. **Backed up Neon** first: `backups/cashthenics-20261230-0045.dump` (58.7 KB, all 18 tables; kept outside Git).
2. **Applied V9** with `.\db\migrate.ps1`. Flyway reported V1–V9 Success at schema version 9. A read-only check found `email_otps.purpose` with default `'verify'`, and the 6 existing codes counted as sign-up codes.
3. **Fast-forwarded `main`** to `2aab4f4`. Render deployed it in about 80 seconds.
4. **Checked the live site:**
   - `/api/health` was ok.
   - `POST /api/auth/forgot-password` with a made-up address returned 202 `sent_if_account_exists`, so no email was sent.
   - A bad reset code returned the 400 "incorrect or has expired" message.
   - The live bundle includes the new screens.

### Still to check

- **A real reset email:** request a code for your own account on the live site, and check that it arrives and whether it lands in spam.
- **Known limit:** after a reset, other devices keep working for up to 15 minutes, until their short-lived sign-in token expires. Their sessions can't be renewed.

---

## v1.1 — on `main`, live

Merged to `main` on 28 December 2026 (`c85e7c7`). Neon was migrated V4–V8 the same day, after a restore rehearsal on a copy ([record](../db/README.md)).

### New for users

1. **Credits (extra money received).** Money → Credits records money that came in besides salary: bonus, gift, refund, freelance, cashback, interest or other, with an optional note. Credits are added to the salary-cycle budget, so "safe to spend today" and savings room include them. A wrong credit is removed and entered again. Credits need an internet connection; they are not queued offline.
2. **Starting between paydays.** On first setup on a day that isn't payday, you choose: enter one total already spent since payday, enter the balance still available, or start with the full budget. The choice is a one-time adjustment that ends at the next payday.
3. **Action button (+) and action wheel.** Tapping + opens a wheel with Expense, Credit, Habits and Savings. Each opens a second wheel of shortcuts (for example Food, Travel, Snacks), then a money keypad with date and note. Habit shortcuts log immediately with Undo; money entries need Save. Holding + and sliding works as one gesture. Back returns one level without losing what was typed, and switching between actions keeps each draft.
4. **Add expense on Home.** A card under the budget lets you type an amount, tap a category and Save without opening the wheel. "More options" opens the full form for another date or a note.
5. **Action button settings (Profile → Action button).** Choose what a single tap does, which actions appear and in what order, which shortcuts sit on each action, the amount each habit tap adds (for example 1 glass of water, 10 minutes of reading), and vibration. Every change saves instantly on this phone. These settings are stored per device and do not sync between phones.
6. **Refunds setting.** Profile → Refunds: **Reduce expenses** (default) nets refunds against spending in the period they arrive; **Count as income** shows them as credit. Both give the same balance, daily amount and savings room. Original purchases are never edited.
7. **Profile tab.** Profile replaces Wrapped in the bottom bar. Wrapped and past recaps open from Profile, and Home shows a "Wrapped so far" card from the 26th to the last day of each month.
8. **Optional update emails.** An unchecked box at sign-up, and a setting in Profile, let people opt in to Cashthenics updates. Turning it off is recorded and respected. The operator tools for a Brevo campaign with an unsubscribe webhook are included; see [EMAIL_UPDATES.md](EMAIL_UPDATES.md) for what has and hasn't been sent.

### Fixed

- **Save could be hidden on short phone screens.** With a phone browser's bars showing, Save sat below the visible area on the add/edit sheet (about 250px below on a 360×520 view) and on the wheel keypad. It is now pinned to the bottom of both, and the on-screen keyboard shrinks the page so Save stays above it.
- **Action button settings looked broken.** Changes waited for a "Save layout" button far down the page, and the preview highlighted a slice that looked like a selection. Settings now save instantly and the preview has no highlight.
- **₹0 on Home right after setup**, caused by loading the dashboard before setup finished.
- **Paise were dropped** in the dashboard and the expense-saved message; amounts now keep them.
- **The quick-add menu closed** when the finger was lifted after a long press.
- **The expense confirmation covered habit controls**, and **pages kept the previous page's scroll position**.
- **Profile showed a "Done" button** even though it is now a tab.

### Behind the scenes

- **Database migrations V4–V8:**
  - V4 adds `credits`.
  - V5 adds `budget_openings`, one starting adjustment per user.
  - V6 adds credit notes, plus a retry key on savings contributions so a repeated save can't be counted twice.
  - V7 adds `profiles.refunds_reduce_spending`, defaulting to true.
  - V8 adds campaign bookkeeping (Brevo list and draft IDs, dispatch times), with no recipient data.
- **New API endpoints:**
  - `GET/POST /api/credits`
  - `DELETE /api/credits/{id}`
  - `POST /api/me/budget-preview`
  - a Brevo unsubscribe webhook (see [EMAIL_UPDATES.md](EMAIL_UPDATES.md))
- **One shared helper** (`frontend/src/lib/expenses.ts`) saves new expenses from both the Home card and the add sheet, so the duplicate-safe `client_id` and offline queueing behave the same everywhere.
- **Phone-size browser checks** in `.qa`: `test.cjs` (full mobile walk-through), `add-screens.mjs` (Save visible at five screen sizes) and `migrations.mjs` (migration check).

### Verified

- **Tests:** backend and frontend tests passed and the production build succeeded at each step; see [V1_1.md](V1_1.md) and [EMAIL_UPDATES.md](EMAIL_UPDATES.md) for the counts.
- **Budget arithmetic:** checked end to end, including credits, savings above the target, deficits and removing a credit.
- **Mobile walk-through** (`.qa/test.cjs`): passed at 320, 360 and 390 widths against a local PostgreSQL 17 server.
- **`.qa/add-screens.mjs`:** passed 15/15 on three consecutive runs.
- **Home card offline:** an expense saved without a connection stayed on the device and synced once on reconnect.
- **Neon migration** V4–V8 applied and validated ([record](../db/README.md)).

### Still open from v1.1

These were not recorded as done:

- **A real-phone test** (Android and, if possible, iPhone): the wheel gestures, vibration, the Home card with the on-screen keyboard, and Save on short screens.
- **Switching the refund setting on PostgreSQL** to confirm the balance doesn't change.
- **Known limits:**
  - Action button settings don't sync between devices.
  - Credits can't be added offline.
  - Refunds aren't linked to the purchase they refund.

---

## v1.0 — first release, 23 December 2026

The first deployed version: free Render web service and Neon PostgreSQL (Singapore), with Brevo for sign-up codes.

- Email-code sign-up and sign-in; data export and account deletion.
- Expenses with categories, editing and undo; budgets that follow the salary date; category limits and alerts; an optional daily limit with daily pockets.
- Habits with streaks; savings goals; monthly and yearly Wrapped.
- Installable from the browser, with an in-app install guide for each phone type.
- Works offline: expenses added offline sync later, and the last saved screens open without internet ("You're offline · showing what was saved at…").
- Waits up to a minute for the free server to wake instead of showing an error.
- Savings above the monthly target are allowed only while money remains (`8a72d64`).
