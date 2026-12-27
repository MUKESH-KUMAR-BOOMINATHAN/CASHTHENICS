"""Cashthenics API. In production it also serves the built frontend (single origin)."""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse

from .config import get_settings
from .db import Base, engine
from .routers import auth, brevo, dashboard, expenses, habits, me, money

log = logging.getLogger("cashthenics")


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Dev/test convenience only. In production the schema is owned by Flyway (db/migration).
    if get_settings().env != "prod":
        Base.metadata.create_all(bind=engine)
    elif get_settings().brevo_setup:
        from threading import Thread

        from .brevo_setup import setup

        Thread(target=setup, daemon=True).start()
    yield


settings = get_settings()
app = FastAPI(
    title="Cashthenics API",
    lifespan=lifespan,
    docs_url="/api/docs" if settings.env != "prod" else None,
    openapi_url="/api/openapi.json" if settings.env != "prod" else None,
)

for r in (auth.router, brevo.router, me.router, expenses.router, habits.router, money.router, dashboard.router):
    app.include_router(r)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.exception_handler(RequestValidationError)
async def friendly_validation(_: Request, exc: RequestValidationError) -> JSONResponse:
    """Turn Pydantic errors into one plain sentence the app can show as-is.

    Never echoes the submitted values, so nothing sensitive ends up in responses or logs.
    """
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(p) for p in first.get("loc", [])[1:]) or "input"
    msg = str(first.get("msg", "Something in the form needs another look.")).removeprefix("Value error, ")
    return JSONResponse(status_code=422, content={"detail": f"{msg}", "field": field})


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    h = response.headers
    h.setdefault("X-Content-Type-Options", "nosniff")
    h.setdefault("X-Frame-Options", "DENY")
    h.setdefault("Referrer-Policy", "same-origin")
    h.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if request.url.path.startswith("/api/"):
        h.setdefault("Cache-Control", "no-store")
    else:
        h.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
            "font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'",
        )
    if settings.cookie_secure:
        h.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response


# ---------- frontend (single-page app) ----------
DIST: Path = settings.frontend_dist


@app.get("/{full_path:path}", include_in_schema=False)
def spa(full_path: str):
    if full_path.startswith("api/"):
        return JSONResponse(status_code=404, content={"detail": "Not found"})
    index = DIST / "index.html"
    if not index.exists():
        return JSONResponse(
            status_code=404,
            content={"detail": "Frontend not built. Run `npm run build` in frontend/ or use the Vite dev server."},
        )
    candidate = (DIST / full_path).resolve()
    if full_path and candidate.is_file() and DIST.resolve() in candidate.parents:
        headers = {}
        if candidate.name in ("sw.js", "index.html", "manifest.webmanifest"):
            headers["Cache-Control"] = "no-cache"
        elif "/assets/" in candidate.as_posix():
            headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return FileResponse(candidate, headers=headers)
    return FileResponse(index, headers={"Cache-Control": "no-cache"})
