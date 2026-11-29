# Working on Cashthenics

Cashthenics is a companion for navigating everyday life away from home. Money and habit screens are tools that support that relationship. Read docs/COMPANION_ROADMAP.md and docs/CHAT_RECORDS_SPEC.md before extending the product.

- Keep shipped capabilities distinct from proposed capabilities. Never invent user research, model choices, test outcomes, or past development evidence.
- Use backend domain services for money arithmetic; preserve Decimal values, salary-cycle boundaries, ownership checks, and idempotency.
- Every record belongs to the authenticated user. A model must never supply trusted user IDs or execute arbitrary database queries.
- Conversation is not permission to save every personal detail. Show proposed records and obtain confirmation before persistence in the first chat release.
- Be warm, transparent, and supportive. Encourage human connection; never imply exclusive attachment or promise that nobody will feel lonely.
- Keep credentials, local databases, private conversations, and generated build files out of Git and Docker contexts.
- Verify backend changes from backend with `.venv/Scripts/python -m pytest`; verify frontend changes from frontend with `npm.cmd test` and `npm.cmd run build` on Windows.
- Record significant decisions and actual verification results in docs. Do not silently expand roadmap scope.
