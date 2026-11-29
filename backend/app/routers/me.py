"""Profile, privacy summary, export, and account deletion (specs 01 and 11)."""

import json
from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import delete, func, select

from ..categories import CATEGORIES, HABIT_PRESETS
from ..deps import DB, CurrentUser, get_profile
from ..models import USER_TABLES, Consent, Expense, Goal, Habit, HabitLog, User
from ..schemas import DeleteAccountIn, MeOut, ProfileIn, ProfileOut
from ..security import verify_password
from ..services import budget as B

router = APIRouter(prefix="/api", tags=["me"])


@router.get("/meta")
def meta() -> dict:
    return {"categories": CATEGORIES, "habit_presets": HABIT_PRESETS}


@router.get("/me", response_model=MeOut)
def me(user: CurrentUser, db: DB) -> MeOut:
    return MeOut(id=user.id, email=user.email, profile=ProfileOut.model_validate(get_profile(db, user)))


@router.put("/me/profile", response_model=ProfileOut)
def update_profile(body: ProfileIn, user: CurrentUser, db: DB) -> ProfileOut:
    profile = get_profile(db, user)
    if profile.onboarded:
        # Freeze closed months with the old numbers before anything changes.
        B.ensure_snapshots(db, user, profile)
    for field, value in body.model_dump().items():
        setattr(profile, field, value.strip() if isinstance(value, str) else value)
    db.commit()
    return ProfileOut.model_validate(profile)


@router.get("/privacy/summary")
def privacy_summary(user: CurrentUser, db: DB) -> dict:
    def count(model) -> int:
        return db.execute(select(func.count()).select_from(model).where(model.user_id == user.id)).scalar_one()

    return {
        "email": user.email,
        "member_since": user.created_at,
        "expenses": count(Expense),
        "habits": count(Habit),
        "habit_checkins": count(HabitLog),
        "goals": count(Goal),
        "consents": [
            {"type": c.type, "version": c.version, "granted_at": c.granted_at}
            for c in db.execute(select(Consent).where(Consent.user_id == user.id)).scalars()
        ],
    }


def _jsonable(v):
    if isinstance(v, Decimal):
        return str(v)
    if isinstance(v, (date, datetime)):
        return v.isoformat()
    return v


@router.get("/privacy/export")
def export(user: CurrentUser, db: DB) -> Response:
    """Everything stored about the user, as one JSON download. Secrets are excluded."""
    data: dict = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "account": {"email": user.email, "created_at": _jsonable(user.created_at)},
    }
    skip_tables = {"refresh_tokens"}
    skip_cols = {"user_id", "token_hash", "password_hash"}
    for model in USER_TABLES:
        table = model.__tablename__
        if table in skip_tables:
            continue
        rows = db.execute(select(model).where(model.user_id == user.id)).scalars().all()
        data[table] = [
            {c.name: _jsonable(getattr(r, c.key)) for c in model.__table__.columns if c.name not in skip_cols} for r in rows
        ]
    body = json.dumps(data, ensure_ascii=False, indent=2)
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    return Response(
        body,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="cashthenics-export-{stamp}.json"', "Cache-Control": "no-store"},
    )


@router.delete("/me", status_code=204)
def delete_account(body: DeleteAccountIn, user: CurrentUser, db: DB) -> Response:
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(403, "That password does not match. Your account was not deleted.")
    for model in USER_TABLES:
        db.execute(delete(model).where(model.user_id == user.id))
    db.execute(delete(User).where(User.id == user.id))
    db.commit()
    response = Response(status_code=204)
    response.delete_cookie("ct_refresh", path="/api/auth")
    return response
