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
