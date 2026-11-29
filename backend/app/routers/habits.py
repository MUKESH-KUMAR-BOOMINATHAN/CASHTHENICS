"""Habits (spec 04): presets and custom habits, auto-saving daily check-in."""

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import func, select

from ..deps import DB, CurrentUser, get_profile, habit_today
from ..models import Habit, HabitLog
from ..schemas import HabitIn, HabitLogIn, HabitPatch
from ..services import habits as H

router = APIRouter(prefix="/api/habits", tags=["habits"])
SOFT_CAP = 5


def _own(db, user_id: int, habit_id: int) -> Habit:
    h = db.get(Habit, habit_id)
    if h is None or h.user_id != user_id:
        raise HTTPException(404, "That habit was not found.")
    return h


@router.get("")
def list_habits(user: CurrentUser, db: DB) -> dict:
    profile = get_profile(db, user)
    summary = H.habits_summary(db, user, habit_today(profile))
    summary["soft_cap"] = SOFT_CAP
    return summary


@router.post("", status_code=201)
def create_habit(body: HabitIn, user: CurrentUser, db: DB) -> dict:
    profile = get_profile(db, user)
    active = db.execute(
        select(func.count()).select_from(Habit).where(Habit.user_id == user.id, Habit.archived_at.is_(None))
    ).scalar_one()
    if active >= 12:
        raise HTTPException(422, "That's a lot of habits already. Archive one before adding another.")
    target = 1 if body.kind == "bool" else body.target
    h = Habit(
        user_id=user.id,
        name=body.name.strip(),
        kind=body.kind,
        target=target,
        unit=body.unit.strip(),
        icon=body.icon or "✅",
        position=active,
        started_on=habit_today(profile),
    )
    db.add(h)
    db.commit()
    return {"id": h.id, "over_soft_cap": active + 1 > SOFT_CAP}


@router.patch("/{habit_id}")
def edit_habit(habit_id: int, body: HabitPatch, user: CurrentUser, db: DB) -> dict:
    profile = get_profile(db, user)
    h = _own(db, user.id, habit_id)
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    if h.kind == "bool":
        changes.pop("target", None)
    if "target" in changes:
        # New target applies from today on; earlier days keep the target they had.
        today = habit_today(profile)
        for log in db.execute(select(HabitLog).where(HabitLog.habit_id == h.id, HabitLog.date >= today)).scalars():
            log.target = changes["target"]
    for k, v in changes.items():
        setattr(h, k, v.strip() if isinstance(v, str) else v)
    db.commit()
    return {"id": h.id}


@router.post("/{habit_id}/archive")
def archive_habit(habit_id: int, user: CurrentUser, db: DB) -> dict:
    profile = get_profile(db, user)
    h = _own(db, user.id, habit_id)
    if h.archived_at is None:
        h.archived_at = datetime.now(timezone.utc)
        h.archived_on = habit_today(profile) - timedelta(days=1)
        db.commit()
    return {"id": h.id, "archived": True}


@router.delete("/{habit_id}", status_code=204)
def delete_habit(habit_id: int, user: CurrentUser, db: DB) -> Response:
    h = _own(db, user.id, habit_id)
    db.delete(h)
    db.commit()
    return Response(status_code=204)


@router.put("/{habit_id}/logs/{day}")
def set_log(habit_id: int, day: date, body: HabitLogIn, user: CurrentUser, db: DB) -> dict:
    profile = get_profile(db, user)
    h = _own(db, user.id, habit_id)
    if h.archived_at is not None:
        raise HTTPException(422, "This habit is archived.")
    today = habit_today(profile)
    if day > today:
        raise HTTPException(422, "You can't check in for a future day.")
    if day < today - timedelta(days=H.EDITABLE_DAYS - 1):
        raise HTTPException(422, "Only the last 7 days can be changed.")
    value = (1.0 if body.value >= 1 else 0.0) if h.kind == "bool" else body.value
    log = db.execute(select(HabitLog).where(HabitLog.habit_id == h.id, HabitLog.date == day)).scalar_one_or_none()
    if log is None:
        log = HabitLog(habit_id=h.id, user_id=user.id, date=day, value=value, target=h.target)
        db.add(log)
    else:
        log.value = value
    db.commit()
    hl = H.logs_by_habit(db, user.id).get(h.id, {})
    done = H.done_days(hl)
    return {
        "habit_id": h.id,
        "date": day,
        "value": value,
        "done": day in done,
        "current_streak": H.current_streak(done, today),
        "longest_streak": H.longest_streak(done),
    }


@router.delete("/{habit_id}/logs/{day}", status_code=204)
def clear_log(habit_id: int, day: date, user: CurrentUser, db: DB) -> Response:
    profile = get_profile(db, user)
    h = _own(db, user.id, habit_id)
    today = habit_today(profile)
    if day > today or day < today - timedelta(days=H.EDITABLE_DAYS - 1):
        raise HTTPException(422, "Only the last 7 days can be changed.")
    log = db.execute(select(HabitLog).where(HabitLog.habit_id == h.id, HabitLog.date == day)).scalar_one_or_none()
    if log:
        db.delete(log)
        db.commit()
    return Response(status_code=204)
