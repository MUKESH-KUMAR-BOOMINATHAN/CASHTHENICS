import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Cookie, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..config import get_settings
from ..deps import DB
from .. import mailer
from ..models import Consent, EmailOtp, Profile, RefreshToken, User
from ..schemas import LoginIn, RegisterIn, ResendCodeIn, TokenOut, VerificationRequiredOut, VerifyEmailIn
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


def _code_hash(user_id: int, code: str) -> str:
    key = get_settings().jwt_secret.encode()
    return hmac.new(key, f"otp:{user_id}:{code}".encode(), hashlib.sha256).hexdigest()


def _send_code(db, user: User) -> bool:
    """Create and email a fresh code. Returns False if the resend cooldown is still running."""
    s = get_settings()
    now = datetime.now(timezone.utc)
    last = db.execute(
        select(EmailOtp).where(EmailOtp.user_id == user.id).order_by(EmailOtp.id.desc()).limit(1)
    ).scalar_one_or_none()
    if last and (now - _aware(last.created_at)).total_seconds() < s.otp_resend_seconds:
        return False
    for old in db.execute(select(EmailOtp).where(EmailOtp.user_id == user.id, EmailOtp.consumed_at.is_(None))).scalars():
        old.consumed_at = now  # only the newest code is valid
    code = f"{secrets.randbelow(1_000_000):06d}"
    db.add(EmailOtp(user_id=user.id, code_hash=_code_hash(user.id, code), expires_at=now + timedelta(minutes=s.otp_minutes)))
    db.commit()
    try:
        mailer.send_otp(user.email, code)
    except mailer.MailError:
        raise HTTPException(503, "We couldn't send the email just now. Please try again in a minute.")
    return True


def _needs_verification(user: User) -> bool:
    return get_settings().email_verification and user.email_verified_at is None


def _verification_response(user: User) -> JSONResponse:
    return JSONResponse(VerificationRequiredOut(email=user.email).model_dump(), status_code=202)


@router.post("/register", response_model=TokenOut | VerificationRequiredOut, status_code=201)
def register(body: RegisterIn, response: Response, db: DB):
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
    if body.email_updates:
        db.add(Consent(user_id=user.id, type="email_updates", version="v1-signup"))
    db.commit()
    if _needs_verification(user):
        _send_code(db, user)
        return _verification_response(user)
    return _issue(db, response, user)


@router.post("/login", response_model=TokenOut | VerificationRequiredOut)
def login(body: LoginIn, request: Request, response: Response, db: DB):
    key = _client_key(request)
    if login_limiter.blocked(key):
        raise HTTPException(429, "Too many attempts. Please wait a minute and try again.")
    user = db.execute(select(User).where(User.email == body.email.strip().lower())).scalar_one_or_none()
    if not verify_password(body.password, user.password_hash if user else None) or user is None:
        login_limiter.record_failure(key)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email or password is incorrect.")
    if _needs_verification(user):
        _send_code(db, user)  # the password was right, so it is safe to say verification is needed
        return _verification_response(user)
    return _issue(db, response, user)


_BAD_CODE = "That code is incorrect or has expired. Request a new one."


@router.post("/verify-email", response_model=TokenOut)
def verify_email(body: VerifyEmailIn, request: Request, response: Response, db: DB) -> TokenOut:
    key = "otp:" + _client_key(request)
    if login_limiter.blocked(key):
        raise HTTPException(429, "Too many attempts. Please wait a minute and try again.")
    user = db.execute(select(User).where(User.email == body.email.strip().lower())).scalar_one_or_none()
    otp = None
    if user is not None:
        otp = db.execute(
            select(EmailOtp)
            .where(EmailOtp.user_id == user.id, EmailOtp.consumed_at.is_(None))
            .order_by(EmailOtp.id.desc())
            .limit(1)
        ).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if user is None or otp is None or _aware(otp.expires_at) <= now or otp.attempts >= get_settings().otp_max_attempts:
        login_limiter.record_failure(key)
        raise HTTPException(400, _BAD_CODE)
    if not hmac.compare_digest(otp.code_hash, _code_hash(user.id, body.code)):
        otp.attempts += 1
        db.commit()
        login_limiter.record_failure(key)
        raise HTTPException(400, _BAD_CODE)
    otp.consumed_at = now
    user.email_verified_at = now
    db.commit()
    return _issue(db, response, user)


@router.post("/resend-code", status_code=202)
def resend_code(body: ResendCodeIn, request: Request, db: DB) -> dict:
    """Answers the same way for every email, so it cannot be used to discover which emails have accounts."""
    key = "resend:" + _client_key(request)
    if login_limiter.blocked(key):
        raise HTTPException(429, "Too many attempts. Please wait a minute and try again.")
    login_limiter.record_failure(key)
    user = db.execute(select(User).where(User.email == body.email.strip().lower())).scalar_one_or_none()
    if user is not None and _needs_verification(user):
        _send_code(db, user)
    return {"status": "sent_if_account_exists"}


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
