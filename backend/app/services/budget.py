"""Budget maths (spec 03). The single source for every money figure the app shows.

The budget month starts on the user's salary day, not the 1st. If the salary day
is 31 and the month is shorter, the month's last day is used.
"""

import calendar
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import BudgetAlert, BudgetLimit, BudgetOpening, BudgetSnapshot, Credit, DailyPocket, Expense, GoalContribution, Profile, User
from ..deps import local_date_of, local_today

ZERO = Decimal("0")
CENT = Decimal("0.01")


def q(x: Decimal) -> Decimal:
    return x.quantize(CENT, rounding=ROUND_HALF_UP)


def salary_date(year: int, month: int, salary_day: int) -> date:
    return date(year, month, min(salary_day, calendar.monthrange(year, month)[1]))


def _add_months(year: int, month: int, delta: int) -> tuple[int, int]:
    idx = year * 12 + (month - 1) + delta
    return idx // 12, idx % 12 + 1


def month_bounds(day: date, salary_day: int) -> tuple[date, date]:
    """Return (start, end) of the budget month containing `day`, both inclusive."""
    this_pay = salary_date(day.year, day.month, salary_day)
    if day >= this_pay:
        start = this_pay
    else:
        y, m = _add_months(day.year, day.month, -1)
        start = salary_date(y, m, salary_day)
    ny, nm = _add_months(start.year, start.month, 1)
    end = salary_date(ny, nm, salary_day) - timedelta(days=1)
    return start, end


def fixed_costs(p: Profile) -> Decimal:
    return q((p.rent or ZERO) + (p.mess_cost or ZERO) + (p.other_fixed or ZERO))


def refund_offset(db: Session, profile: Profile, start: date, end: date, gross: Decimal) -> Decimal:
    """Reclassify receipts for display only. Unmatched excess stays in credits."""
    if not profile.refunds_reduce_spending or gross <= ZERO:
        return q(ZERO)
    refunds = db.scalar(select(func.sum(Credit.amount)).where(
        Credit.user_id == profile.user_id, Credit.deleted_at.is_(None),
        Credit.kind == "Refund", Credit.received_on.between(start, end),
    )) or ZERO
    return q(min(gross, refunds))


def spent_between(db: Session, user_id: int, start: date, end: date, category: str | None = None) -> Decimal:
    stmt = select(func.coalesce(func.sum(Expense.amount), 0)).where(
        Expense.user_id == user_id,
        Expense.deleted_at.is_(None),
        Expense.spent_on >= start,
        Expense.spent_on <= end,
    )
    if category:
        stmt = stmt.where(Expense.category == category)
    return q(Decimal(str(db.execute(stmt).scalar_one())))


def totals_by_category(db: Session, user_id: int, start: date, end: date) -> dict[str, Decimal]:
    rows = db.execute(
        select(Expense.category, func.sum(Expense.amount))
        .where(
            Expense.user_id == user_id,
            Expense.deleted_at.is_(None),
            Expense.spent_on >= start,
            Expense.spent_on <= end,
        )
        .group_by(Expense.category)
    ).all()
    return {cat: q(Decimal(str(total))) for cat, total in rows}


def daily_totals(db: Session, user_id: int, start: date, end: date) -> dict[date, Decimal]:
    rows = db.execute(
        select(Expense.spent_on, func.sum(Expense.amount))
        .where(
            Expense.user_id == user_id,
            Expense.deleted_at.is_(None),
            Expense.spent_on >= start,
            Expense.spent_on <= end,
        )
        .group_by(Expense.spent_on)
    ).all()
    return {d: q(Decimal(str(total))) for d, total in rows}


@dataclass
class MonthPlan:
    start: date
    end: date
    salary: Decimal
    fixed: Decimal
    savings_target: Decimal
    contributed: Decimal = ZERO
    credits: Decimal = ZERO
    opening_adjustment: Decimal = ZERO
    opening_mode: str | None = None

    @property
    def spendable(self) -> Decimal:
        return q(self.salary + self.credits + self.opening_adjustment - self.fixed - max(self.savings_target, self.contributed))

    def available_to_save(self, spent: Decimal) -> Decimal:
        return q(max(ZERO, self.salary + self.credits + self.opening_adjustment - self.fixed - spent - self.contributed))


def initial_adjustment(profile: Profile, mode: str, amount: Decimal) -> Decimal:
    if mode == "spent":
        return q(-amount)
    # Balance is already net of the user's fixed costs and savings reserve.
    planned = profile.monthly_salary - fixed_costs(profile) - profile.savings_target
    return q(amount - planned)


def cycle_plan(db, user_id, start, end, salary, fixed, target) -> MonthPlan:
    net = db.scalar(select(func.sum(GoalContribution.amount)).where(
        GoalContribution.user_id == user_id,
        GoalContribution.contributed_on.between(start, end),
    )) or ZERO
    # Withdrawing earlier months' savings doesn't create salary this month.
    credits = db.scalar(select(func.sum(Credit.amount)).where(
        Credit.user_id == user_id, Credit.deleted_at.is_(None), Credit.received_on.between(start, end),
    )) or ZERO
    plan = MonthPlan(start, end, q(salary), q(fixed), q(target), max(ZERO, q(net)), q(credits))
    opening = db.get(BudgetOpening, user_id)
    if opening and start <= opening.started_on <= end:
        plan.opening_adjustment = opening.adjustment
        plan.opening_mode = opening.mode
    return plan


def snapshot_plan(db, snap) -> MonthPlan:
    return cycle_plan(db, snap.user_id, snap.month_start, snap.month_end,
                      snap.salary, snap.fixed, snap.savings_target)


def current_month(db: Session, user: User, profile: Profile, today: date | None = None) -> MonthPlan:
    today = today or local_today(profile)
    start, end = month_bounds(today, profile.salary_day)
    # After a salary-day change, never overlap a month that is already closed.
    last = db.execute(
        select(BudgetSnapshot.month_end)
        .where(BudgetSnapshot.user_id == user.id)
        .order_by(BudgetSnapshot.month_end.desc())
        .limit(1)
    ).scalar_one_or_none()
    if last is not None and last >= start:
        start = min(last + timedelta(days=1), today)
        if end < start:
            end = start
    return cycle_plan(db, user.id, start, end, profile.monthly_salary, fixed_costs(profile), profile.savings_target)


def budget_status(db: Session, user: User, profile: Profile, today: date | None = None) -> dict:
    """Everything the budget card and header need.

    Safe to spend today = (spendable - spent before today) / days left including today,
    minus what was already spent today. This keeps "today" stable during the day
    instead of shrinking with every expense, which feels fairer and is easier to read.

    With a daily limit, today's amount is the lower of that limit and the automatic
    share; the buffer is what would be left at month end if every remaining day,
    today included, used the full limit. Pockets earmark part of today's amount for
    one category and reset each day (docs/specs/DAILY_PLAN.md).
    """
    today = today or local_today(profile)
    plan = current_month(db, user, profile, today)
    spent = spent_between(db, user.id, plan.start, plan.end)
    offset = refund_offset(db, profile, plan.start, plan.end, spent)
    spent_today = spent_between(db, user.id, today, today)
    spent_before_today = spent - spent_today
    days_total = (plan.end - plan.start).days + 1
    days_left = max((plan.end - today).days + 1, 1)
    spendable = plan.spendable
    money_left = q(spendable - spent)
    available = max(spendable - spent_before_today, ZERO)  # for today and every day after it
    auto_allowance = q(available / days_left)
    daily_limit = q(profile.daily_limit or ZERO)
    if daily_limit > 0:
        # The user's own cap. Money it leaves unused is a month-end buffer, not a bigger tomorrow.
        daily_allowance = min(daily_limit, auto_allowance)
        buffer = q(max(available - daily_limit * days_left, ZERO))
    else:
        daily_allowance = auto_allowance
        buffer = q(ZERO)
    left_today = q(daily_allowance - spent_today)
    pockets = pockets_today(db, user.id, today)
    pocket_held = q(sum((max(p["left"], ZERO) for p in pockets), ZERO))

    if spendable <= 0:
        state = "no_room"  # salary does not cover fixed costs + savings, or salary is 0
    elif money_left < 0:
        state = "over"
    elif spent > offset and spent - offset >= (spendable - offset) * Decimal("0.85"):
        state = "tight"
    else:
        state = "ok"

    return {
        "month_start": plan.start,
        "month_end": plan.end,
        "days_total": days_total,
        "days_left": days_left,
        "day_of_month": days_total - days_left + 1,
        "salary": plan.salary,
        "credits": plan.credits - offset,
        "refunds_applied": offset,
        "gross_spent": spent,
        "opening_adjustment": plan.opening_adjustment,
        "opening_mode": plan.opening_mode,
        "fixed": plan.fixed,
        "rent": q(profile.rent),
        "mess_cost": q(profile.mess_cost),
        "other_fixed": q(profile.other_fixed),
        "savings_target": plan.savings_target,
        "savings_reserved": max(plan.savings_target, plan.contributed),
        "spendable": spendable - offset,
        "spent": spent - offset,
        "spent_today": spent_today,
        "money_left": money_left,
        "over_by": q(-money_left) if money_left < 0 else ZERO,
        "daily_allowance": daily_allowance,
        "auto_allowance": auto_allowance,
        "daily_limit": daily_limit,
        "buffer": buffer,
        "left_today": left_today,
        "pockets": pockets,
        "pocket_held": pocket_held,
        "free_left_today": q(left_today - pocket_held),
        "state": state,
    }


# ---------- daily pockets ----------
def pockets_today(db: Session, user_id: int, today: date) -> list[dict]:
    """Each pocket starts every day at its full amount; yesterday's leftover never carries over."""
    rows = db.execute(
        select(DailyPocket).where(DailyPocket.user_id == user_id).order_by(DailyPocket.position, DailyPocket.id)
    ).scalars().all()
    if not rows:
        return []
    spent = totals_by_category(db, user_id, today, today)
    out = []
    for p in rows:
        used = spent.get(p.category, ZERO)
        out.append(
            {
                "category": p.category,
                "daily_amount": q(p.daily_amount),
                "spent_today": used,
                "left": q(p.daily_amount - used),  # negative = over the pocket
            }
        )
    return out


# ---------- category limits and one-time alerts ----------
def limits_status(db: Session, user: User, start: date, end: date) -> list[dict]:
    limits = db.execute(select(BudgetLimit).where(BudgetLimit.user_id == user.id)).scalars().all()
    by_cat = totals_by_category(db, user.id, start, end)
    out = []
    for lim in limits:
        if lim.monthly_limit <= 0:
            continue
        used = by_cat.get(lim.category, ZERO)
        out.append(
            {
                "category": lim.category,
                "limit": q(lim.monthly_limit),
                "spent": used,
                "pct": int((used / lim.monthly_limit * 100).to_integral_value(rounding=ROUND_HALF_UP)),
            }
        )
    out.sort(key=lambda r: r["pct"], reverse=True)
    return out


def check_alerts(db: Session, user: User, profile: Profile) -> None:
    """Create 70% and 100% alerts, at most once per category, threshold, and month."""
    plan = current_month(db, user, profile)
    existing = {
        (a.category, a.threshold)
        for a in db.execute(
            select(BudgetAlert).where(BudgetAlert.user_id == user.id, BudgetAlert.month_start == plan.start)
        ).scalars()
    }
    for row in limits_status(db, user, plan.start, plan.end):
        for threshold in (70, 100):
            if row["pct"] >= threshold and (row["category"], threshold) not in existing:
                db.add(BudgetAlert(user_id=user.id, month_start=plan.start, category=row["category"], threshold=threshold))
    db.commit()


# ---------- month snapshots ----------
def ensure_snapshots(db: Session, user: User, profile: Profile, today: date | None = None) -> None:
    """Freeze every budget month that has ended and has no snapshot yet.

    Called before any profile change, so a snapshot always uses the profile that
    was in force for that month.
    """
    today = today or local_today(profile)
    last_end = db.execute(
        select(BudgetSnapshot.month_end)
        .where(BudgetSnapshot.user_id == user.id)
        .order_by(BudgetSnapshot.month_end.desc())
        .limit(1)
    ).scalar_one_or_none()
    if last_end is not None:
        cursor = last_end + timedelta(days=1)
    else:
        first_expense = db.execute(
            select(func.min(Expense.spent_on)).where(Expense.user_id == user.id, Expense.deleted_at.is_(None))
        ).scalar_one_or_none()
        joined = local_date_of(user.created_at, profile)
        first_credit = db.scalar(select(func.min(Credit.received_on)).where(
            Credit.user_id == user.id, Credit.deleted_at.is_(None)))
        cursor = min(d for d in (first_expense, first_credit, joined) if d is not None)
        cursor = month_bounds(cursor, profile.salary_day)[0]

    created = False
    while True:
        start, end = month_bounds(cursor, profile.salary_day)
        start = max(start, cursor)
        if end >= today:
            break
        db.add(
            BudgetSnapshot(
                user_id=user.id,
                month_start=start,
                month_end=end,
                salary=q(profile.monthly_salary),
                fixed=fixed_costs(profile),
                savings_target=q(profile.savings_target),
                spent=spent_between(db, user.id, start, end),
            )
        )
        created = True
        cursor = end + timedelta(days=1)
    if created:
        db.commit()


def refresh_snapshot_spent(db: Session, user_id: int, day: date) -> None:
    """An expense edited into a closed month updates that month's spent total.

    Salary and fixed costs stay frozen; only the logged spending is corrected.
    """
    snap = db.execute(
        select(BudgetSnapshot).where(
            BudgetSnapshot.user_id == user_id, BudgetSnapshot.month_start <= day, BudgetSnapshot.month_end >= day
        )
    ).scalar_one_or_none()
    if snap is not None:
        snap.spent = spent_between(db, user_id, snap.month_start, snap.month_end)
        db.commit()
