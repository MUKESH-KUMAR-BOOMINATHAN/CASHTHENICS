# Database migrations (Flyway)

Production schema is owned by Flyway. The app does not create tables when `CT_ENV=prod`.

- `migration/V1__baseline.sql` — PostgreSQL baseline, generated from the SQLAlchemy models.
- Never edit an applied migration. Add `V2__description.sql`, etc., and keep `backend/app/models.py` in sync
  (`backend/tests/test_flyway_schema.py` fails if a model table/column is missing from the SQL).

## Run (before each deploy, against an empty or Flyway-managed database)

```
docker run --rm -v "%CD%/db/migration:/flyway/sql" flyway/flyway:10 \
  -url="jdbc:postgresql://HOST:5432/DBNAME?sslmode=require" -user=USER -password=PASSWORD migrate
```
(use `$PWD` instead of `%CD%` on macOS/Linux/Git Bash). Then `flyway info` to confirm V1 is applied.
Back up before applying anything after V1.

Status: V1 has not yet been applied to a real PostgreSQL instance; the drift test checks names only, not types.

## Neon + Render

- Create the Neon project/database. Neon gives a *direct* host and a *pooled* host (`-pooler` in the name).
- **Flyway** uses the direct host: `jdbc:postgresql://<direct-host>/<db>?sslmode=require`. Run it from your machine with the Docker command above.
- **The app** (`CT_DATABASE_URL` on Render) uses the pooled host, rewritten as `postgresql+psycopg://USER:PASSWORD@<pooler-host>/<db>?sslmode=require`.
- Render's free plan sleeps after ~15 minutes idle, so the first request after a quiet period is slow. Neon free also auto-suspends its compute.
