"""Habit streaks and scores (spec 04).

- A day counts when the logged value reaches the target that was in force that day.
- Today not logged yet does not break a streak: the day has not ended.
- A missing day in the past and a logged zero both end a streak.
"""

from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Habit, HabitLog, User

EDITABLE_DAYS = 7


def _done(value: float | None, target: float | None) -> bool:
    if value is None:
        return False
    if not target or target <= 0:
        return value > 0
    return value >= target - 1e-9


def logs_by_habit(db: Session, user_id: int, start: date | None = None, end: date | None = None) -> dict[int, dict[date, HabitLog]]:
    stmt = select(HabitLog).where(HabitLog.user_id == user_id)
    if start:
        stmt = stmt.where(HabitLog.date >= start)
    if end:
        stmt = stmt.where(HabitLog.date <= end)
    out: dict[int, dict[date, HabitLog]] = {}
    for log in db.execute(stmt).scalars():
        out.setdefault(log.habit_id, {})[log.date] = log
    return out


def done_days(logs: dict[date, HabitLog]) -> set[date]:
    return {d for d, log in logs.items() if _done(log.value, log.target)}


def current_streak(done: set[date], today: date) -> int:
    d = today if today in done else today - timedelta(days=1)
    n = 0
    while d in done:
        n += 1
        d -= timedelta(days=1)
    return n


def longest_streak(done: set[date]) -> int:
    best = run = 0
    prev: date | None = None
    for d in sorted(done):
        run = run + 1 if prev is not None and d - prev == timedelta(days=1) else 1
        best = max(best, run)
        prev = d
    return best


def score(habits: list[Habit], logs: dict[int, dict[date, HabitLog]], start: date, end: date) -> int | None:
    """Share (0-100) of habit-days in [start, end] where the target was met."""
    total = met = 0
    d = start
    while d <= end:
        for h in habits:
            if d < h.started_on or (h.archived_on is not None and d > h.archived_on):
                continue
            total += 1
            log = logs.get(h.id, {}).get(d)
            if log is not None and _done(log.value, log.target):
                met += 1
        d += timedelta(days=1)
    return round(met * 100 / total) if total else None


def active_habits(db: Session, user: User) -> list[Habit]:
    return list(
        db.execute(
            select(Habit)
            .where(Habit.user_id == user.id, Habit.archived_at.is_(None))
            .order_by(Habit.position, Habit.id)
        ).scalars()
    )


def habits_summary(db: Session, user: User, today: date) -> dict:
    habits = active_habits(db, user)
    logs = logs_by_habit(db, user.id)
    items = []
    for h in habits:
        hl = logs.get(h.id, {})
        done = done_days(hl)
        today_log = hl.get(today)
        last7 = []
        for i in range(EDITABLE_DAYS - 1, -1, -1):
            d = today - timedelta(days=i)
            log = hl.get(d)
            last7.append(
                {
                    "date": d,
                    "value": log.value if log else None,
                    "done": d in done,
                    "active": d >= h.started_on,
                }
            )
        items.append(
            {
                "id": h.id,
                "name": h.name,
                "kind": h.kind,
                "target": h.target,
                "unit": h.unit,
                "icon": h.icon,
                "today_value": today_log.value if today_log else None,
                "done_today": today in done,
                "current_streak": current_streak(done, today),
                "longest_streak": longest_streak(done),
                "last7": last7,
            }
        )
    this_week = score(habits, logs, today - timedelta(days=6), today)
    last_week = score(habits, logs, today - timedelta(days=13), today - timedelta(days=7))
    return {
        "today": today,
        "habits": items,
        "weekly_score": this_week,
        "previous_score": last_week,
        "score_change": (this_week - last_week) if this_week is not None and last_week is not None else None,
        "done_today": sum(1 for i in items if i["done_today"]),
        "total_today": len(items),
    }


def period_stats(db: Session, user: User, start: date, end: date) -> dict:
    """Habit figures for a Wrapped period, including archived habits' history."""
    habits = list(db.execute(select(Habit).where(Habit.user_id == user.id)).scalars())
    logs = logs_by_habit(db, user.id, start, end)
    per = []
    best_streak = 0
    best_streak_habit = None
    for h in habits:
        if h.started_on > end or (h.archived_on is not None and h.archived_on < start):
            continue
        hl = logs.get(h.id, {})
        done = done_days(hl)
        last_day = min(end, h.archived_on) if h.archived_on else end
        days = (last_day - max(start, h.started_on)).days + 1
        if days <= 0:
            continue
        ls = longest_streak(done)
        if ls > best_streak:
            best_streak, best_streak_habit = ls, h.name
        per.append({"name": h.name, "icon": h.icon, "done_days": len(done), "days": days, "rate": round(len(done) * 100 / days)})
    per.sort(key=lambda r: (r["rate"], r["done_days"]), reverse=True)
    return {
        "habits": per,
        "checkins_done": sum(r["done_days"] for r in per),
        "completion": score([h for h in habits if h.started_on <= end], logs, start, end),
        "best_habit": per[0] if per and per[0]["done_days"] > 0 else None,
        "best_streak": best_streak,
        "best_streak_habit": best_streak_habit,
    }
