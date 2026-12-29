# Gaps and requirements

Status: **proposed, 24 December 2026. Nothing in this document is implemented yet.** It lists what the live app (commit 1a67a79, https://cashthenics.onrender.com) does not do today, and what each missing piece must do before it counts as done. Adding an item to a release still needs a dated entry in [decisions](../decisions/README.md) (see [AGENTS.md](../../AGENTS.md): no silent scope growth).

## Where the gaps come from

| Source | What it told us |
| --- | --- |
| Founder and roommate feedback after the first deployment (23–24 Dec 2026) | Roommate wants all data usable without internet; install failed on some phones (fixed); first open after idle showed an error (fixed); local run broken (fixed) |
| Known gaps in the [pilot launch plan](../PILOT_LAUNCH_PLAN.md) and [repository status](../REPOSITORY_STATUS.md) | Password reset, rejected-offline-entry recovery, browser tests, backups, email deliverability |
| Deep research on other expense apps, 23 Dec 2026 (22 verified claims; Wallet, Monefy, Splitwise, Splitkaro, Google Play policy, Account Aggregator, MDN storage) | Offline-only data loss, partial exports and paid backups in other apps; roommate splitting as standard; SMS and AA limits; browser storage eviction |
| Code audit, 24 Dec 2026 | Confirmed absent: password reset, recurring bills, shared expenses, expense text search, CSV export, custom categories, reminders, error monitoring, offline reading, statement import |

Already in the app, so **not** gaps: expense add/edit/delete with undo, offline expense entry with duplicate-safe sync, salary-day budget months, category limits and alerts, daily limit and pockets, habits and streaks, goals, monthly and yearly Wrapped, full JSON export, account deletion, email-code sign-up, install helper, dark mode, category filter on Money.

## Priorities

- **P0: trust and safety.** Needed before inviting pilot users beyond the founder's circle.
- **P1: the roommate request.** Offline use and getting data out.
- **P2: convenience and growth.** Valuable, but each needs its own decision record first.

Effort is a rough estimate (S ≈ a day, M ≈ a few days, L ≈ a week or more), not a commitment.

---

## P0: trust and safety

### R1. Password reset — M
**Status: implemented on `dev`, 30 December 2026** (see [release notes](../RELEASE_NOTES.md)). Not yet tested with a real inbox.
**Gap:** a user who forgets their password is locked out; today the operator must delete the account.
**Must:**
- "Forgot password?" on sign-in sends a 6-digit code to the account email, reusing the existing code rules (HMAC-stored, 10-minute expiry, 5 tries, 60-second resend).
- The same response is shown whether or not the email exists, so the screen cannot be used to discover accounts.
- A successful reset revokes every existing session (refresh tokens).

**Done when:** tests cover a wrong code, an expired code, an unknown email and session revocation, and the flow works on the live site with a real inbox.

### R2. Recovery for offline expenses the server rejects — S
**Gap:** a queued offline expense that the server permanently rejects (for example invalid after a category change) disappears with no message.
**Must:** keep rejected items, show them in a "Couldn't save" list with the reason, and let the user edit and retry or discard them.
**Done when:** a test forces a 4xx response for a queued item, the item stays visible, and it can be fixed and saved.

### R3. Automatic backups and a restore drill — M
**Gap:** backups are manual (`db/backup.ps1`), and the restore drill in the pilot plan has not been run.
**Must:**
- A daily automatic `pg_dump` of Neon, stored outside Neon and Render, keeping at least 7 days.
- One documented restore into a throwaway database, proving that records come back and deleted accounts stay deleted.

**Done when:** 7 consecutive daily dumps exist and the drill result is recorded in [repository status](../REPOSITORY_STATUS.md).

### R4. Error monitoring and alerts — S
**Gap:** nobody is told when the live app throws errors or goes down.
**Must:**
- The operator is alerted by email on server errors (5xx) and on a failing `/api/health`.
- Logs carry a request ID, never request bodies, money amounts or email addresses.
- Free tools only.

**Done when:** a deliberately triggered test error reaches the operator.

### R5. Browser workflow tests — M
**Gap:** only unit tests exist; sign-up, offline sync and deletion are checked by hand.
**Must:** automated browser tests run in CI for: sign-up, adding an expense, adding one offline and syncing it once, export, sign-out clearing local data, and account deletion.
**Done when:** these tests run in CI and fail if any of those flows break.

### R6. Email delivery health — S
**Gap:** codes go out from a Gmail address through Brevo, so some land in spam. The Brevo key expires on 22 Dec 2027 and is lost early after 90 days unused.
**Must:**
- Add a calendar reminder to rotate the Brevo key before 22 Dec 2027.
- Record which inbox providers deliver codes to spam.
- Plan a custom sender domain with SPF and DKIM before public launch.

**Done when:** delivery results from at least 3 inbox providers are recorded.

---

## P1: the roommate request (offline and data access)

### R7. Full offline reading — L
**Status: implemented 24 December 2026** (see [repository status](../REPOSITORY_STATUS.md)). Not yet verified on a real phone or iPhone.
**Gap:** only *adding* an expense works offline. History, totals, budgets, daily plan, habits, goals and charts need internet. Your roommate asked for all of it offline.
**Must:**
- Keep a copy of the signed-in user's data on the phone in IndexedDB: expenses for the current and previous budget month at least (full history if storage allows), budget state, daily plan, habits and logs, goals, and profile.
- Without internet, the screens show this copy with a clear **"Offline · last updated <time>"** label. Totals shown offline must be the server's last numbers; the phone must not do its own money arithmetic ([AGENTS.md](../../AGENTS.md): backend owns money arithmetic).
- Refresh the copy on app open, when the connection returns, and when the app comes back to the foreground. Do not rely on the Background Sync API, which some browsers (notably Safari) lack.
- Ask for persistent storage (`navigator.storage.persist()`) after install or first sign-in, and show storage status in Settings. The server stays the real copy: a browser that is short of space can delete all of a site's data at once.
- Sign-out and account deletion wipe the local copy (shared-phone rule, as today).

**Done when:** in airplane mode an installed app shows Home, Money, Habits and Wrapped from the last sync with the offline label; reconnecting refreshes it; signing out leaves no records on the device. Verified on an Android phone and, if available, an iPhone.

### R8. More actions offline — M
**Gap:** editing or deleting an expense and ticking a habit need internet.
**Must:**
- Queue these actions with idempotency keys, as expense entry already does.
- Apply them in order when back online.
- If the record changed on the server meanwhile, keep the server's version and tell the user what was not applied. Never merge silently.

**Done when:** tests cover a duplicate retry, an out-of-order replay, and the conflict message.

### R9. CSV export and expense search — S
**Gap:** export is JSON only (complete, but hard to open in Excel), and there is no text search over expenses.
**Must:**
- Settings offers an expenses CSV (date, amount, category, note) alongside the full JSON.
- Money gets a search over note text and a date range, combined with the existing category filter.

**Done when:** the CSV opens correctly in Excel and Google Sheets with ₹ amounts intact, and search returns only the signed-in user's records.

---

## P2: convenience and growth (each needs a decision record first)

### R10. Recurring bills — M
**Gap:** rent, Wi-Fi, subscriptions and EMIs must be logged by hand each time. Decision 007 deferred auto-logging because it saves records the user did not confirm.
**Proposal:** recurring *reminders* that open a pre-filled expense on the due date (same pattern as pockets' "Log ₹40"). Nothing is saved until the user taps Save.

### R11. Custom categories — S
**Gap:** 14 fixed categories.
**Proposal:** users can add, rename or hide their own categories, with a cap (for example 20). Built-in category keys stay stable for budgets and Wrapped.

### R12. Roommate / shared expenses — L
**Gap:** no groups or splits. Other apps treat this as standard (Splitwise and Splitkaro: equal, unequal, ratio and item splits, settling up in the fewest payments). Splitwise limits free entries per day, according to a support statement the research did not verify.
**Proposal:**
- Groups by invite, with unequal splits and settle-up.
- Each member sees only the shared expenses, never another member's personal budget.
- No daily cap on free entries.

**Needs first:** a privacy review of what group members can see, and a decision record. This is the biggest new feature in this document.

### R13. Bank statement import — M
**Gap:** no import. A web app cannot read SMS. Account Aggregator data can go only to regulated Financial Information Users, which Cashthenics is not.
**Proposal:** upload a bank CSV (and later PDF), preview the parsed rows, and save only what the user confirms. Files are not kept after import.

### R14. Play Store listing — S
**Gap:** installable only from the browser.
**Proposal:** wrap the same app as a Trusted Web Activity (US$25 one-time Google Play fee). It runs the same code and updates from the same server.

### R15. Reminders — on the roadmap (V5)
Opt-in reminders with quiet hours are already planned in the [roadmap](../COMPANION_ROADMAP.md); listed here only for completeness.

---

## Already planned elsewhere (not repeated here)

These are V3–V6 in the [companion roadmap](../COMPANION_ROADMAP.md): chat-based entry with confirmation, supportive companion and consent-based memory, questions over your own data, gentle continuity, and voice, language and messaging channels.

## Out of scope, by decision or by limit

- **Reading SMS:** not possible in a web app. A native Play app would need Google's reviewed SMS exception.
- **Account Aggregator as a data receiver:** only regulated entities qualify.
- **Saving parsed or automatic records without the user confirming:** decision 002/007 principle.
- **Keeping the server awake with pings:** declined by the founder on 24 Dec 2026. The "Waking up" splash covers the first slow open on the free plan.

## Suggested order

R1 → R2 → R7 → R9 → R3 → R4 → R5 → R8 → R6, then decide on P2 items with users. R7 is the roommate's request; R1 and R2 protect users before the pilot grows.
