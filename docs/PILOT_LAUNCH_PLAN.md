# Pilot launch plan: deploy and test with two real users

Drafted 1 December 2026. This is a plan. Nothing in it has been carried out yet. Record actual results in [REPOSITORY_STATUS.md](REPOSITORY_STATUS.md) as each phase completes.

## Scope

- **What:** the V2.1 "dependable foundation" pilot from the [roadmap](COMPANION_ROADMAP.md). Manual expense entry, budgets, offline queue, export, deletion, email-code sign-up. No chat or companion features.
- **Who:** the operator (you) plus **at least two real users** who are not the operator. This is smaller than the 5–10 user pilot in [EVALUATION.md](EVALUATION.md), which is for the V3 chat release.
- **Where:** Render free web service + Neon free PostgreSQL + Brevo free email. Private invite only; no public announcement.
- **How long:** about 1 day to deploy and smoke-test, then **7 days** of real use.

## Known gaps to accept (or fix) before inviting anyone

| Gap | Pilot handling |
| --- | --- |
| No password reset | Ask users to save the password in a password manager. If one is lost, the operator deletes the account on request and the user signs up again. |
| Render free sleeps after ~15 min idle | Tell users the first open may take up to a minute. Optional: a free uptime monitor pinging `/api/health`. |
| Neon free has short restore history | Take a manual `pg_dump` daily during the pilot (Phase 5). |
| Single-address Brevo sender | Expect some codes in spam; tell users to check. A custom domain with SPF/DKIM is a later fix. |
| No browser workflow tests | Covered manually by the Phase 4 checklist. |
| Rejected offline entries have no recovery UI | Watch for it in the pilot; ask users to report any entry that disappears. |

## Phase 0: local pre-flight

1. Backend tests: `cd backend; .venv/Scripts/python -m pytest`, all must pass.
2. Frontend: `cd frontend; npm.cmd test; npm.cmd run build`, both must pass.
3. `docker compose up -d --build` from the repo root, then open http://localhost:8000. Sign up, add an expense, sign out.
4. Commit and push `main` (Render deploys from Git). Note the commit hash.

**Done when:** all three checks pass and the hash is recorded.

## Phase 1: service accounts

Do these yourself in each provider's website. Never paste keys into chat, Git or Docker files.

1. **Brevo:** create the account, verify your sender email address, create an API key (SMTP & API → API keys).
2. **Neon:** create the project and database. Copy both connection strings:
   - **direct** host (no `-pooler`), used by Flyway;
   - **pooled** host (`-pooler`), used by the app.
3. Store all three secrets in a password manager.

## Phase 2: migrate the database

1. Copy `db/neon.env.example` to `db/neon.env` (git- and docker-ignored) and fill in the **direct** host, user and password.
2. From the repo root in PowerShell: `.\db\migrate.ps1` (runs `migrate`, then `info`).

**Done when:** `info` shows V1, V2 and V3 as Success. The script and both migrations were tested on a local PostgreSQL 17 on 1 December 2026; any error against Neon stops the launch.

## Phase 3: deploy on Render

1. Render → New → Blueprint → select this repository. It reads `render.yaml`.
2. Paste the secret values when asked:
   - `CT_DATABASE_URL` = `postgresql+psycopg://<user>:<password>@<pooler-host>/<db>?sslmode=require`
   - `CT_BREVO_API_KEY` = the Brevo key
   - `CT_MAIL_FROM` = the verified sender address
3. Wait for the deploy. Check the logs for startup errors (the app refuses to start if a secret is missing).
4. Open `https://<service>.onrender.com/api/health` and expect `{"status":"ok"}`.

**Done when:** health is ok and the deployed commit matches the Phase 0 hash.

## Phase 4: operator smoke test

Use **two disposable accounts (A and B)** you control, on a laptop and on a phone. Mark each row pass/fail with a date.

| # | Check | Pass? |
| --- | --- | --- |
| 1 | Sign up A with a real address; code arrives (check spam); time to arrival noted | |
| 2 | Wrong code rejected; resend works after 60 s | |
| 3 | Sign in, add 3 expenses, set a budget; totals correct | |
| 4 | Turn on airplane mode, add an expense, turn it off; it syncs once (no duplicate) | |
| 5 | Export data; file contains A's records only | |
| 6 | Sign up B on the same browser after signing A out; B sees none of A's data, including offline items | |
| 7 | Install the PWA on Android (Chrome → Install app) and on iPhone (Safari → Share → Add to Home Screen) | |
| 8 | Sign out clears local data; sign back in restores server data | |
| 9 | Delete account B; B can no longer sign in; A unaffected | |
| 10 | Leave the app idle 20+ min, reopen; it wakes and works | |

**Done when:** all rows pass. Any failure in rows 5, 6 or 9 (data isolation/deletion) blocks the pilot until fixed.

## Phase 5: backup and restore drill

Run `.\db\backup.ps1` from the repo root. It reads `PG_URL` (direct host) from `db/neon.env`, writes `backups/cashthenics-<date>.dump`, and lists the tables in the dump. Its default `postgres:18` client (Neon project is Postgres 18.7) must match Neon's major version (Neon console); otherwise pass `-PgImage postgres:<version>`.

`backups/` and `*.dump` are already excluded from Git and Docker builds. Keep copies somewhere outside Neon and Render.

Restore drill, once before inviting users:

1. Start a throwaway local database: `docker run -d --name restore-test -e POSTGRES_PASSWORD=test -p 5433:5432 postgres:18`
2. Restore: `docker run --rm -v "${PWD}/backups:/backups" postgres:18 pg_restore -d "postgresql://postgres:test@host.docker.internal:5433/postgres" --no-owner /backups/cashthenics-<date>.dump`
3. Check that account A's expenses are present and account B is absent (it was deleted).
4. Remove it: `docker rm -f restore-test`

**Done when:** the restore contains the expected records. During the pilot, take a dump daily.

## Phase 6: pilot with two real users

### Recruit

- At least **two** people who are not the operator, ideally:
  - one Android user and one iPhone user;
  - at least one who lives away from home and actually tracks spending (the target audience).
- Before they sign up, tell them in plain words:
  - this is a test version; data might be lost and the app may be slow to open;
  - what is stored (email, expenses, budgets) and where (Neon database, EU/US region as chosen);
  - they can export and delete their account at any time, and the operator will delete on request;
  - there is no password reset yet;
  - feedback is voluntary, and they can use made-up expenses if they prefer.
- Get a clear "yes" from each (a message is enough). Record date of consent, not personal details, in the results.

### Onboard (day 1, ~15 min call or in person)

Watch without coaching while each user signs up, installs the app on their phone and adds their first expense. Note where they hesitate or get stuck.

### Use (days 1–7)

Ask each user to:

- record real (or realistic) expenses on at least 5 of the 7 days;
- try adding one expense with no internet;
- export their data once near the end.

### Operator during the pilot

- Daily: Render logs for errors, Brevo for failed sends, Neon usage, and a `pg_dump`.
- Reply to reported problems within a day; record each as an issue with date and impact.

### Feedback (day 7, ~15 min each)

1. What did you use it for? What did you stop using, and why?
2. Did anything go wrong, look wrong, or lose data?
3. Was anything slow or confusing? (sign-up, code email, offline, install)
4. Did anything feel intrusive or unclear about your data?
5. Would you keep using it? What one change would matter most?

### Measure

- Active days per user (out of 7), number of expenses, offline syncs.
- Count and severity of bugs; any data loss or wrong totals.
- Code email delivery: arrived / spam / missing.
- Time from opening the link to first saved expense.

Report counts as counts. Two users show whether the app works for real people, not whether the product succeeds.

## Stop rules

Pause the pilot, tell the users, and fix first if any of these happen:

- one user can see or change another user's data;
- confirmed expenses are lost or wrong totals persist;
- account deletion leaves data behind;
- sign-up codes fail for more than one attempt in a row;
- a secret is exposed (rotate it immediately).

## Exit criteria (to widen beyond two users)

- All Phase 4 checks pass on the deployed app.
- Restore drill passed and daily backups ran for the full pilot.
- Both users completed 7 days with no data-loss or isolation incident.
- Each reported bug is fixed or written down with a decision.
- Before more users: password reset, scheduled backups, and a decision on paid tiers vs. free tiers.

## Results log

Append to [REPOSITORY_STATUS.md](REPOSITORY_STATUS.md): date, commit, deployed URL, phase results (pass/fail per row), backup/restore result, pilot counts, feedback summary, open issues, and the decision on what comes next.
