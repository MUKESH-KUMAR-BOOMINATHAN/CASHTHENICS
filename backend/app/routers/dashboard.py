"""Dashboard (spec 05) and Wrapped. One aggregated call for the home screen."""

from datetime import date, timedelta

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import select

from ..categories import LABELS
from ..deps import DB, CurrentUser, get_profile, habit_today, local_now
from ..models import BudgetAlert, Expense, Goal, Habit
from ..schemas import ExpenseOut
from ..services import budget as B
from ..services import habits as H
from ..services import wrapped as W
from .money import list_goal_views

router = APIRouter(prefix="/api", tags=["dashboard"])


def _greeting(hour: int) -> str:
    if hour < 5:
        return "Up late"
    if hour < 12:
        return "Good morning"
    if hour < 17:
        return "Good afternoon"
    return "Good evening"


@router.get("/dashboard")
def dashboard(user: CurrentUser, db: DB) -> dict:
    profile = get_profile(db, user)
    now = local_now(profile)
    today = now.date()
    budget = B.budget_status(db, user, profile, today)
    start, end = budget["month_start"], budget["month_end"]

    # Spending by category: top six, the rest grouped as Other.
    by_cat = sorted(B.totals_by_category(db, user.id, start, end).items(), key=lambda kv: kv[1], reverse=True)
    top = [{"key": k, "label": LABELS.get(k, k), "amount": v} for k, v in by_cat[:6]]
    rest = sum((v for _, v in by_cat[6:]), B.ZERO)
    if rest > 0:
        top.append({"key": "rest", "label": "Everything else", "amount": B.q(rest)})

    daily_map = B.daily_totals(db, user.id, start, end)
    daily = []
    d = start
    while d <= end:
        daily.append({"date": d, "amount": daily_map.get(d, B.ZERO), "future": d > today})
        d += timedelta(days=1)

    recent = db.execute(
        select(Expense)
        .where(Expense.user_id == user.id, Expense.deleted_at.is_(None))
        .order_by(Expense.spent_on.desc(), Expense.id.desc())
        .limit(5)
    ).scalars().all()

    alerts = db.execute(
        select(BudgetAlert)
        .where(BudgetAlert.user_id == user.id, BudgetAlert.month_start == start, BudgetAlert.seen_at.is_(None))
        .order_by(BudgetAlert.threshold.desc())
    ).scalars().all()

    habits = H.habits_summary(db, user, habit_today(profile, now))
    goals = [g for g in list_goal_views(db, user, profile) if not g["completed"]][:3]

    has_expense = db.execute(select(Expense.id).where(Expense.user_id == user.id).limit(1)).first() is not None
    has_habit = db.execute(select(Habit.id).where(Habit.user_id == user.id).limit(1)).first() is not None
    has_goal = db.execute(select(Goal.id).where(Goal.user_id == user.id).limit(1)).first() is not None

    wrap_info = W.available(db, user, profile)
    # Nudge to the last month's Wrapped during the first week of a new budget month.
    wrapped_ready = wrap_info["latest_complete"] if (today - start).days < 7 else None

    return {
        "greeting": _greeting(now.hour),
        "name": profile.display_name,
        "today": today,
        "budget": budget,
        "limits": B.limits_status(db, user, start, end)[:4],
        "alerts": [
            {"id": a.id, "category": a.category, "label": LABELS.get(a.category, a.category), "threshold": a.threshold}
            for a in alerts
        ],
        "categories": top,
        "daily": daily,
        "habits": habits,
        "goals": goals,
        "recent": [ExpenseOut.model_validate(e) for e in recent],
        "last_category": recent[0].category if recent else None,
        "first_run": {"expense": has_expense, "habit": has_habit, "goal": has_goal},
        "wrapped_ready": wrapped_ready,
    }


@router.get("/wrapped")
def wrapped_index(user: CurrentUser, db: DB) -> dict:
    return W.available(db, user, get_profile(db, user))


@router.get("/wrapped/month")
def wrapped_month(user: CurrentUser, db: DB, start: date | None = Query(default=None)) -> dict:
    data = W.month_wrap(db, user, get_profile(db, user), start)
    if data is None:
        raise HTTPException(404, "No Wrapped for that month yet.")
    return data


@router.get("/wrapped/year")
def wrapped_year(user: CurrentUser, db: DB, year: int = Query(ge=2000, le=2100)) -> dict:
    return W.year_wrap(db, user, get_profile(db, user), year)
