# Cashthenics

Start with the [complete documentation index](docs/README.md) for the companion vision, release plan, architecture, digital wellbeing, privacy, evaluation, and operations.

Cashthenics is a companion for navigating daily life away from home: feeling heard, managing money, building routines, and finding the next manageable step. The PWA is its first delivery channel. Chat and conversational record capture are planned, not yet implemented.

- [Companion vision and upcoming versions](docs/COMPANION_ROADMAP.md)
- [Chat-to-record specification](docs/CHAT_RECORDS_SPEC.md)
- [Repository verification and baseline](docs/REPOSITORY_STATUS.md)

Money and habits for people living in PGs: a safe-to-spend number for today, 10-second expense logging, habit streaks, and a monthly and yearly **Wrapped**. Mobile-first, installable on Android as a PWA.

- Product specs: [docs/specs/README.md](docs/specs/README.md) and the original documents in [docs/PGPal/](docs/PGPal/)
- Build plan and status: [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md)

## Stack

| Part | Tech |
|---|---|
| Frontend | React 18, Vite, TypeScript, Tailwind CSS 4, TanStack Query, vite-plugin-pwa |
| Backend | FastAPI, SQLAlchemy 2, Pydantic 2, Argon2, PyJWT |
| Database | SQLite locally; PostgreSQL in production via `CT_DATABASE_URL` |
| Deploy | One Docker image: FastAPI serves the API under `/api` and the built app at `/` |

## Run it locally

You need Python 3.12+ and Node 20+.

```bash
# 1. Backend (terminal 1)
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements-dev.txt     # macOS/Linux: .venv/bin/pip
.venv/Scripts/python -m scripts.seed_demo             # optional demo data
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000

# 2. Frontend (terminal 2)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The demo account is `demo@cashthenics.app` / `demo-pass-2026`, with about 3 months of data and past Wrapped stories.

**Try it on your Android phone:** connect the phone to the same Wi-Fi network, run `npm run dev`, and open the "Network" URL Vite prints (for example `http://192.168.1.20:5173`). Installing to the home screen needs HTTPS, so test installation on the deployed URL.

**Production-like run on one port:** `cd frontend && npm run build`, then start uvicorn and open http://localhost:8000.

## Share with a friend for a quick test (from your PC)

1. Put production settings in `backend/.env` (git ignores this file):
   ```
   CT_ENV=prod
   CT_COOKIE_SECURE=true
   CT_JWT_SECRET=<random 48+ characters>
   ```
   Never expose the server without this file: the built-in development secret is public.
2. Build the app once: `cd frontend && npm run build`. Re-run the build after every code change, because port 8000 serves the built copy, not your live edits.
3. Start the server without `--reload`:
   `.venv\Scripts\python -m uvicorn app.main:app --port 8000 --proxy-headers --forwarded-allow-ips 127.0.0.1`
4. In a second terminal, open a tunnel. Use `127.0.0.1`, not `localhost`; on Windows `localhost` adds a delay to every new connection.
   `"C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://127.0.0.1:8000`
5. Share the `https://….trycloudflare.com` link it prints. The link works only while both terminals stay open, and it changes every time you restart the tunnel.

If the server or tunnel stops, open apps show "Reconnecting…" and recover by themselves when it's back; nobody is signed out.

## Tests

```bash
cd backend && .venv/Scripts/python -m pytest     # 37 tests
cd frontend && npm test && npm run build         # unit tests, type check, build
```

The backend tests cover the following:
- User A can never read, change, or delete user B's data.
- Money maths: decimals and salary-day month boundaries, including the 31st in February.
- Streaks: missed days, logged zeros, the 4 AM day boundary, and target changes.
- Wrapped personalities.
- Alerts fire once per threshold.
- Account deletion leaves no rows behind.

## Deploy (Render or Railway)

1. Create a PostgreSQL database and a web service from this repo's `Dockerfile`.
2. Set these environment variables:
   - `CT_DATABASE_URL=postgresql+psycopg://…`
   - `CT_JWT_SECRET=<random 48+ chars>`
   - `CT_ENV=prod`
   - `CT_COOKIE_SECURE=true`
3. Open the HTTPS URL on an Android phone in Chrome, then tap **Install app** or **Add to Home screen**.

The app refuses to start in `prod` with the dev secret or with insecure cookies.

## How the money maths works

- The budget month starts on the user's salary day. On the 31st it falls back to the month's last day in shorter months.
- **Free to spend** = salary − (rent + mess + other fixed) − savings target.
- **Safe to spend today** = (free to spend − spent before today) ÷ days left including today, minus what has already been spent today. The number stays steady through the day instead of shrinking with every purchase, and it never goes negative on screen.
- Closed months are frozen as snapshots, so a raise never rewrites last month's Wrapped.
- Every figure comes from `backend/app/services/`. The dashboard, budget page, and Wrapped all call the same functions, so they can't disagree.

## Known gaps (next steps)

- **Alembic migrations.** Tables are created at startup today. Add Alembic before the first production schema change.
- **Accounts.** Password reset by email, email verification, and "log out everywhere" are not built yet.
- **Rate limiting** keeps failed-login counts in memory, which works for one server process. Move it to Redis if you scale out.
- **Not started yet:** the AI features (V3 to V5), reminders and push notifications (V6), and a Play Store wrap (TWA).
