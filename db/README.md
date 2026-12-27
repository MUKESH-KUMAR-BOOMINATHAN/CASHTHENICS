# Database migrations (Flyway)

Production schema is owned by Flyway. The app does not create tables when `CT_ENV=prod`.

- `migration/V1__baseline.sql` — PostgreSQL baseline, generated from the SQLAlchemy models.
- Never edit an applied migration. Add `V2__description.sql`, etc., and keep `backend/app/models.py` in sync
  (`backend/tests/test_flyway_schema.py` fails if a model table/column is missing from the SQL).

## Migrate Neon from Windows

Run from the repository root on the branch whose SQL you intend to deploy. Start Docker Desktop in Linux container mode. Check that the ignored `db/neon.env` targets the intended database and that PG_URL and FLYWAY_URL point to the same direct endpoint. For a new setup copy `db/neon.env.example` and fill it locally. Keep secrets out of terminal history. Rehearse on a separate Neon branch first.

```powershell
git branch --show-current
.\db\migrate.ps1 info
.\db\backup.ps1
```

Use the backup script's `-PgImage` option to match the Neon PostgreSQL major version (default postgres:18). Verify the dump and table listing, then test restoring to a separate database before touching production. Stop on unexpected migration history or backup errors.

```powershell
.\db\migrate.ps1 migrate
.\db\migrate.ps1 validate
.\db\migrate.ps1 info
```

From V3 the pending set on dev is V4 credits, V5 budget openings, V6 wheel entries, V7 refund preference and V8 campaign dispatch history. Confirm success through V8 before deploying dev code. Never run clean or baseline to resolve a mismatch. If deployment fails, keep the previous app running and investigate before restoring or applying corrective SQL.

## Neon + Render

### 28 December 2026 migration record

The configured Neon database started at V3. A PostgreSQL 18 custom dump restored all 15 public tables into an isolated temporary PostgreSQL 18.7 container. Flyway applied V4–V8 and validated all eight migrations there, then on Neon. Read-only checks confirmed 18 public tables, the new columns and the validated goal contribution uniqueness constraint. Flyway 10.22 warned that PostgreSQL 18 exceeds its tested range. No app release or campaign send accompanied this database change.

- Create the Neon project/database. Neon gives a *direct* host and a *pooled* host (`-pooler` in the name).
- **Flyway** uses the direct host: `jdbc:postgresql://<direct-host>/<db>?sslmode=require`. Run it from your machine with the scripts above.
- **The app** (`CT_DATABASE_URL` on Render) uses the pooled host, rewritten as `postgresql+psycopg://USER:PASSWORD@<pooler-host>/<db>?sslmode=require`.
- Render's free plan sleeps after ~15 minutes idle, so the first request after a quiet period is slow. Neon free also auto-suspends its compute.
