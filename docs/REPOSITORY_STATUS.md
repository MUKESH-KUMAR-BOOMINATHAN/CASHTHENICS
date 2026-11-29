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
