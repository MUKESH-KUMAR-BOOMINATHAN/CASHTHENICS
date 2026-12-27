"""Budget, category limits, alerts, and savings goals (spec 03)."""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from ..models import Credit
from ..schemas import CreditIn, CreditOut

from ..deps import DB, CurrentUser, get_profile, local_date_of, local_today
from ..models import BudgetAlert, BudgetLimit, BudgetSnapshot, DailyPocket, Goal, GoalContribution, Profile, User
from ..schemas import ContributionIn, DailyPlanIn, GoalIn, GoalPatch, LimitsIn
from ..services import budget as B

router = APIRouter(prefix="/api", tags=["money"])


@router.get("/credits", response_model=list[CreditOut])
def list_credits(user: CurrentUser, db: DB):
    return db.scalars(select(Credit).where(
        Credit.user_id == user.id, Credit.deleted_at.is_(None)
    ).order_by(Credit.received_on.desc(), Credit.id.desc())).all()


@router.post("/credits", response_model=CreditOut, status_code=201)
def add_credit(body: CreditIn, user: CurrentUser, db: DB, response: Response):
    if not date(2000, 1, 1) <= body.received_on <= local_today(get_profile(db, user)):
        raise HTTPException(422, "Choose a date from 2000 through today.")
    credit = Credit(user_id=user.id, **body.model_dump())
    db.add(credit)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        credit = db.scalar(select(Credit).where(Credit.user_id == user.id, Credit.client_id == body.client_id))
        if credit is None:
            raise
        if credit.deleted_at or any(getattr(credit, k) != v for k, v in body.model_dump().items()):
            raise HTTPException(409, "Credit already changed. Check your history.")
        response.status_code = 200
    return credit


@router.delete("/credits/{credit_id}", status_code=204)
def remove_credit(credit_id: int, user: CurrentUser, db: DB) -> Response:
    credit = db.scalar(select(Credit).where(Credit.user_id == user.id, Credit.id == credit_id))
    if credit is None:
        raise HTTPException(404, "Credit not found.")
    credit.deleted_at = datetime.now(timezone.utc)
    db.commit()
    return Response(status_code=204)


@router.get("/budget/current")
def budget_current(user: CurrentUser, db: DB) -> dict:
    profile = get_profile(db, user)
    status = B.budget_status(db, user, profile)
    status["limits"] = B.limits_status(db, user, status["month_start"], status["month_end"])
    return status


@router.get("/budget/history")
def budget_history(user: CurrentUser, db: DB) -> list[dict]:
    profile = get_profile(db, user)
    B.ensure_snapshots(db, user, profile)
    snaps = db.execute(
        select(BudgetSnapshot).where(BudgetSnapshot.user_id == user.id).order_by(BudgetSnapshot.month_start.desc())
    ).scalars()
    history = []
    for s in snaps:
        offset = B.refund_offset(db, profile, s.month_start, s.month_end, s.spent)
        history.append({
            "month_start": s.month_start,
            "month_end": s.month_end,
            "spendable": B.snapshot_plan(db, s).spendable - offset,
            "spent": s.spent - offset,
            "refunds_applied": offset,
        })
    return history


@router.get("/budget/limits")
def get_limits(user: CurrentUser, db: DB) -> dict:
    profile = get_profile(db, user)
    rows = db.execute(select(BudgetLimit).where(BudgetLimit.user_id == user.id)).scalars()
    spendable = B.current_month(db, user, profile).spendable
    # Gentle starting suggestions as a share of spendable money.
    shares = {"food_delivery": "0.15", "groceries": "0.10", "travel": "0.10", "shopping": "0.10", "entertainment": "0.08"}
    return {
        "limits": {r.category: r.monthly_limit for r in rows},
        "suggested": {k: B.q(max(spendable, B.ZERO) * Decimal(v)).to_integral_value() for k, v in shares.items()},
    }


@router.put("/budget/limits")
def set_limits(body: LimitsIn, user: CurrentUser, db: DB) -> dict:
    profile = get_profile(db, user)
    existing = {r.category: r for r in db.execute(select(BudgetLimit).where(BudgetLimit.user_id == user.id)).scalars()}
    for cat, value in body.limits.items():
        if value <= 0:
            if cat in existing:
                db.delete(existing[cat])
        elif cat in existing:
            existing[cat].monthly_limit = value
        else:
            db.add(BudgetLimit(user_id=user.id, category=cat, monthly_limit=value))
    db.commit()
    B.check_alerts(db, user, profile)
    return {"ok": True}


# ---------- daily plan: optional daily limit + daily pockets ----------
def _daily_plan(db, user: User, profile: Profile) -> dict:
    rows = db.execute(
        select(DailyPocket).where(DailyPocket.user_id == user.id).order_by(DailyPocket.position, DailyPocket.id)
    ).scalars()
    return {
        "daily_limit": B.q(profile.daily_limit or B.ZERO),
        "pockets": [{"category": p.category, "daily_amount": B.q(p.daily_amount)} for p in rows],
    }


@router.get("/budget/daily-plan")
def get_daily_plan(user: CurrentUser, db: DB) -> dict:
    return _daily_plan(db, user, get_profile(db, user))


@router.put("/budget/daily-plan")
def set_daily_plan(body: DailyPlanIn, user: CurrentUser, db: DB) -> dict:
    """Replace the whole daily plan. Never creates expenses; logging stays the user's action."""
    profile = get_profile(db, user)
    held = sum((p.daily_amount for p in body.pockets), B.ZERO)
    if body.daily_limit > 0 and held > body.daily_limit:
        raise HTTPException(
            422, f"Your daily pockets add up to ₹{B.q(held)}, more than your daily limit of ₹{B.q(body.daily_limit)}."
        )
    profile.daily_limit = body.daily_limit
    db.execute(delete(DailyPocket).where(DailyPocket.user_id == user.id))
    db.flush()
    for i, p in enumerate(body.pockets):
        db.add(DailyPocket(user_id=user.id, category=p.category, daily_amount=p.daily_amount, position=i))
    db.commit()
    return _daily_plan(db, user, profile)


@router.post("/alerts/{alert_id}/seen", status_code=204)
def alert_seen(alert_id: int, user: CurrentUser, db: DB) -> Response:
    a = db.get(BudgetAlert, alert_id)
    if a is None or a.user_id != user.id:
        raise HTTPException(404, "Alert not found.")
    a.seen_at = datetime.now(timezone.utc)
    db.commit()
    return Response(status_code=204)


# ---------- goals ----------
def goal_view(db, g: Goal, today: date, profile: Profile) -> dict:
    contribs = db.execute(
        select(GoalContribution).where(GoalContribution.goal_id == g.id).order_by(GoalContribution.contributed_on)
    ).scalars().all()
    saved = B.q(sum((c.amount for c in contribs), B.ZERO))
    remaining = max(g.target_amount - saved, B.ZERO)
    projected = None
    if remaining > 0 and g.completed_at is None:
        window_start = today - timedelta(days=60)
        recent = [c for c in contribs if c.contributed_on >= window_start]
        recent_sum = sum((c.amount for c in recent), B.ZERO)
        if recent and recent_sum > 0:
            span = max((today - min(c.contributed_on for c in recent)).days, 14)
            per_day = recent_sum / span
            projected = today + timedelta(days=int((remaining / per_day).to_integral_value()) or 1)
    return {
        "id": g.id,
        "name": g.name,
        "emoji": g.emoji,
        "target_amount": g.target_amount,
        "saved": saved,
        "remaining": B.q(remaining),
        "pct": min(int(saved * 100 / g.target_amount), 100) if g.target_amount > 0 else 0,
        "due_date": g.due_date,
        "projected_date": projected,
        "on_track": (projected <= g.due_date) if (projected and g.due_date) else None,
        "completed": g.completed_at is not None,
        "completed_on": local_date_of(g.completed_at, profile) if g.completed_at else None,
        "contributions": [{"id": c.id, "amount": c.amount, "date": c.contributed_on} for c in reversed(contribs[-20:])],
    }


def _own_goal(db, user_id: int, goal_id: int) -> Goal:
    g = db.get(Goal, goal_id)
    if g is None or g.user_id != user_id:
        raise HTTPException(404, "That goal was not found.")
    return g


def list_goal_views(db, user: User, profile: Profile) -> list[dict]:
    today = local_today(profile)
    goals = db.execute(select(Goal).where(Goal.user_id == user.id).order_by(Goal.completed_at.is_not(None), Goal.id)).scalars()
    return [goal_view(db, g, today, profile) for g in goals]


@router.get("/goals")
def list_goals(user: CurrentUser, db: DB) -> list[dict]:
    return list_goal_views(db, user, get_profile(db, user))


@router.post("/goals", status_code=201)
def create_goal(body: GoalIn, user: CurrentUser, db: DB) -> dict:
    profile = get_profile(db, user)
    g = Goal(user_id=user.id, name=body.name.strip(), emoji=body.emoji or "🎯", target_amount=body.target_amount, due_date=body.due_date)
    db.add(g)
    db.commit()
    return goal_view(db, g, local_today(profile), profile)


@router.patch("/goals/{goal_id}")
def edit_goal(goal_id: int, body: GoalPatch, user: CurrentUser, db: DB) -> dict:
    profile = get_profile(db, user)
    g = _own_goal(db, user.id, goal_id)
    changes = body.model_dump(exclude_unset=True)
    completed = changes.pop("completed", None)
    for k, v in changes.items():
        if v is None and k != "due_date":
            continue
        setattr(g, k, v.strip() if isinstance(v, str) else v)
    if completed is True and g.completed_at is None:
        g.completed_at = datetime.now(timezone.utc)
    elif completed is False:
        g.completed_at = None
    db.commit()
    return goal_view(db, g, local_today(profile), profile)


@router.delete("/goals/{goal_id}", status_code=204)
def delete_goal(goal_id: int, user: CurrentUser, db: DB) -> Response:
    g = _own_goal(db, user.id, goal_id)
    db.execute(delete(GoalContribution).where(GoalContribution.goal_id == g.id))
    db.delete(g)
    db.commit()
    return Response(status_code=204)


@router.post("/goals/{goal_id}/contributions", status_code=201)
def add_contribution(goal_id: int, body: ContributionIn, user: CurrentUser, db: DB, response: Response) -> dict:
    # Serialize contributions across all of this user's goals on PostgreSQL.
    profile = db.execute(select(Profile).where(Profile.user_id == user.id).with_for_update()).scalar_one()
    g = _own_goal(db, user.id, goal_id)
    today = local_today(profile)
    if body.client_id:
        previous = db.scalar(select(GoalContribution).where(
            GoalContribution.user_id == user.id, GoalContribution.client_id == body.client_id))
        if previous:
            if previous.goal_id != g.id or previous.amount != body.amount:
                raise HTTPException(409, "This entry has already been saved with different details.")
            response.status_code = 200
            return goal_view(db, g, today, profile)
    saved = sum((c.amount for c in db.execute(select(GoalContribution).where(GoalContribution.goal_id == g.id)).scalars()), B.ZERO)
    if saved + body.amount < 0:
        raise HTTPException(422, "You can't take out more than you've saved in this goal.")
    if body.amount > 0:
        plan = B.current_month(db, user, profile, today)
        available = plan.available_to_save(B.spent_between(db, user.id, plan.start, plan.end))
        if body.amount > available:
            raise HTTPException(422, f"Only ₹{available:.2f} is available to save this salary cycle.")
    db.add(GoalContribution(goal_id=g.id, user_id=user.id, amount=body.amount, contributed_on=today,
                            client_id=body.client_id))
    db.flush()
    if saved + body.amount >= g.target_amount and g.completed_at is None:
        g.completed_at = datetime.now(timezone.utc)
    db.commit()
    view = goal_view(db, g, today, profile)
    view["just_completed"] = view["completed"] and saved < g.target_amount
    return view
