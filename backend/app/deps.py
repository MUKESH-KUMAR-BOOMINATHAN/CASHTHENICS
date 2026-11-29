"""Shared request dependencies. Every protected endpoint gets the user from here,
so no endpoint can forget to scope its queries to the signed-in user."""

from datetime import date, datetime, timedelta, timezone
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from .db import get_db
from .models import Profile, User
from .security import decode_access_token

DB = Annotated[Session, Depends(get_db)]


def get_current_user(db: DB, authorization: Annotated[str | None, Header()] = None) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Please sign in again.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not authorization or not authorization.lower().startswith("bearer "):
        raise unauthorized
    user_id = decode_access_token(authorization.split(" ", 1)[1].strip())
    if user_id is None:
        raise unauthorized
    user = db.get(User, user_id)
    if user is None:
        raise unauthorized
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_profile(db: Session, user: User) -> Profile:
    profile = db.get(Profile, user.id)
    if profile is None:  # created at sign-up; this is only a safety net
        profile = Profile(user_id=user.id)
        db.add(profile)
        db.commit()
    return profile


def user_tz(profile: Profile) -> ZoneInfo:
    try:
        return ZoneInfo(profile.timezone or "Asia/Kolkata")
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("Asia/Kolkata")


def local_now(profile: Profile) -> datetime:
    return datetime.now(user_tz(profile))


def local_date_of(moment: datetime, profile: Profile) -> date:
    """Local calendar date of a stored timestamp (SQLite returns naive UTC values)."""
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(user_tz(profile)).date()


def local_today(profile: Profile) -> date:
    """Calendar date for money (expenses use the real calendar day)."""
    return local_now(profile).date()


def habit_today(profile: Profile, now: datetime | None = None) -> date:
    """Habit day: ends at day_end_hour, so a 1 AM check-in counts for the day before."""
    now = now or local_now(profile)
    return (now - timedelta(hours=profile.day_end_hour or 0)).date()
