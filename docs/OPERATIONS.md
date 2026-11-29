# Operations plan

The root README gives current setup. This document defines release requirements; no production deployment is claimed.

## Before launch

Run backend tests and frontend tests/build from a clean checkout. Keep secrets, local databases and dependencies outside Git/Docker context. Configure production secrets, secure cookies and managed PostgreSQL. Add reviewed migrations before schema changes. Assign an operator, support contact, recovery-time target and acceptable data-loss target.

## Deployment

Record commit/image identifiers. Back up and verify data. Apply reviewed migrations once; deploy and smoke-test auth, expense entry, budget refresh, chat confirmation when available, export and deletion using disposable accounts. Test native authentication separately. Do not seed a public demo account into a real-user production database.

## Recovery

Record last compatible image/schema. Prefer backward-compatible migrations; code rollback does not undo schema changes. Restore backups into an isolated database and verify critical records/workflows before switching traffic. Apply deletion safeguards so restoration does not revive deleted users. Document backup expiry.

## Monitoring and incidents

Track latency, errors, database failures, confirmation retries/duplicates, provider timeout/cost, queue depth and reminder delivery. Log request IDs and safe codes, never raw chat or sensitive records. Cap provider usage per account and globally. On provider failure preserve drafts and allow manual entry.

For incidents, disable the affected capability, preserve redacted diagnostics, assess scope, fix and rerun regressions. Rotate exposed credentials. Reconcile data-integrity failures before normal writes resume. Explain actual impact and recovery honestly; define communication responsibility before public release.
