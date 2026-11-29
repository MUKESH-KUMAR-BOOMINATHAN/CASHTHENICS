from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Cookie, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..config import get_settings
from ..deps import DB
from ..models import Consent, Profile, RefreshToken, User
from ..schemas import LoginIn, RegisterIn, TokenOut
from ..security import (
    create_access_token,
    hash_password,
    hash_refresh_token,
    login_limiter,
    new_refresh_token,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])
COOKIE = "ct_refresh"
COOKIE_PATH = "/api/auth"


def _set_refresh_cookie(response: Response, raw: str) -> None:
    s = get_settings()
    response.set_cookie(
        COOKIE,
        raw,
        max_age=s.refresh_token_days * 86400,
        httponly=True,
        secure=s.cookie_secure,
        samesite="lax",
        path=COOKIE_PATH,
    )


def _issue(db, response: Response, user: User) -> TokenOut:
    raw, digest = new_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=digest,
            expires_at=datetime.now(timezone.utc) + timedelta(days=get_settings().refresh_token_days),
        )
    )
    db.commit()
    _set_refresh_cookie(response, raw)
    return TokenOut(access_token=create_access_token(user.id))


def _client_key(request: Request) -> str:
    return request.client.host if request.client else "unknown"


@router.post("/register", response_model=TokenOut, status_code=201)
def register(body: RegisterIn, response: Response, db: DB) -> TokenOut:
    if not body.age_confirmed:
        raise HTTPException(422, "Cashthenics is for adults. Please confirm you are 18 or older.")
    if not body.accept_policy:
        raise HTTPException(422, "Please accept the privacy policy and terms to continue.")
    if db.execute(select(User.id).where(User.email == body.email)).first():
        raise HTTPException(409, "An account with this email already exists. Try signing in instead.")
    user = User(email=body.email, password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account with this email already exists. Try signing in instead.")
    version = get_settings().policy_version
    db.add(Profile(user_id=user.id))
    db.add(Consent(user_id=user.id, type="privacy_and_terms", version=version))
    db.add(Consent(user_id=user.id, type="age_18_plus", version=version))
    db.commit()
    return _issue(db, response, user)


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, request: Request, response: Response, db: DB) -> TokenOut:
    key = _client_key(request)
    if login_limiter.blocked(key):
        raise HTTPException(429, "Too many attempts. Please wait a minute and try again.")
    user = db.execute(select(User).where(User.email == body.email.strip().lower())).scalar_one_or_none()
    if not verify_password(body.password, user.password_hash if user else None) or user is None:
        login_limiter.record_failure(key)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email or password is incorrect.")
    return _issue(db, response, user)


@router.post("/refresh", response_model=TokenOut)
def refresh(response: Response, db: DB, ct_refresh: str | None = Cookie(default=None)) -> TokenOut:
    """Rotate the refresh token: the old one is revoked and a new one is set."""
    if not ct_refresh:
        raise HTTPException(401, "Please sign in again.")
    row = db.execute(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(ct_refresh))).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if row is None or row.revoked_at is not None or _aware(row.expires_at) <= now:
        response.delete_cookie(COOKIE, path=COOKIE_PATH)
        raise HTTPException(401, "Please sign in again.")
    row.revoked_at = now
    user = db.get(User, row.user_id)
    if user is None:
        raise HTTPException(401, "Please sign in again.")
    return _issue(db, response, user)


@router.post("/logout", status_code=204)
def logout(response: Response, db: DB, ct_refresh: str | None = Cookie(default=None)) -> Response:
    if ct_refresh:
        row = db.execute(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(ct_refresh))).scalar_one_or_none()
        if row and row.revoked_at is None:
            row.revoked_at = datetime.now(timezone.utc)
            db.commit()
    response = Response(status_code=204)
    response.delete_cookie(COOKIE, path=COOKIE_PATH)
    return response


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
