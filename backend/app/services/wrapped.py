"""Wrapped: monthly and yearly recaps (the headline feature).

Every figure comes from the same budget and habit functions as the rest of the app.
The tone is celebratory and kind: an over-budget month is "a month that taught you
something", never a failure.
"""

from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import extract, func, select
from sqlalchemy.orm import Session

from ..categories import LABELS
from ..models import BudgetSnapshot, Expense, Goal, GoalContribution, Profile, User
from . import budget as B
from . import habits as H

WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
ZERO = Decimal("0")


def _pct(part: Decimal, whole: Decimal) -> int:
    return int(round(float(part) * 100 / float(whole))) if whole > 0 else 0


def _label(start: date, end: date) -> str:
    if start.day == 1 and (end + timedelta(days=1)).day == 1:
        return start.strftime("%B %Y")
    return f"{start.day} {start.strftime('%b')} – {end.day} {end.strftime('%b %Y')}"


def available(db: Session, user: User, profile: Profile) -> dict:
    B.ensure_snapshots(db, user, profile)
    snaps = db.execute(
        select(BudgetSnapshot).where(BudgetSnapshot.user_id == user.id).order_by(BudgetSnapshot.month_start.desc())
    ).scalars().all()
    cur = B.current_month(db, user, profile)
    months = [{"start": cur.start, "end": cur.end, "label": _label(cur.start, cur.end), "complete": False}]
    months += [{"start": s.month_start, "end": s.month_end, "label": _label(s.month_start, s.month_end), "complete": True} for s in snaps]
    years = sorted(
        {
            int(y)
            for (y,) in db.execute(
                select(extract("year", Expense.spent_on)).where(Expense.user_id == user.id, Expense.deleted_at.is_(None)).distinct()
            )
        }
        | {cur.start.year},
        reverse=True,
    )
    return {"months": months, "years": years, "latest_complete": months[1]["start"] if len(months) > 1 else None}


def _spending_stats(db: Session, user_id: int, start: date, end: date) -> dict:
    """Spending facts for [start, end] (end already capped at today)."""
    rows = db.execute(
        select(Expense).where(
            Expense.user_id == user_id,
            Expense.deleted_at.is_(None),
            Expense.spent_on >= start,
            Expense.spent_on <= end,
        )
    ).scalars().all()
    spent = B.q(sum((e.amount for e in rows), ZERO))
    by_cat: dict[str, Decimal] = {}
    count_cat: dict[str, int] = {}
    by_day: dict[date, Decimal] = {}
    by_weekday = [ZERO] * 7
    for e in rows:
        by_cat[e.category] = by_cat.get(e.category, ZERO) + e.amount
        count_cat[e.category] = count_cat.get(e.category, 0) + 1
        by_day[e.spent_on] = by_day.get(e.spent_on, ZERO) + e.amount
        by_weekday[e.spent_on.weekday()] += e.amount

    days = (end - start).days + 1 if end >= start else 0
    no_spend_days = sum(1 for i in range(days) if by_day.get(start + timedelta(days=i), ZERO) == 0)
    cats = sorted(by_cat.items(), key=lambda kv: kv[1], reverse=True)
    biggest = max(rows, key=lambda e: (e.amount, e.spent_on), default=None)
    top_weekday = max(range(7), key=lambda i: by_weekday[i]) if spent > 0 else None
    weekend = by_weekday[5] + by_weekday[6]
    busiest_day = max(by_day.items(), key=lambda kv: kv[1], default=None)

    return {
        "spent": spent,
        "expense_count": len(rows),
        "days": days,
        "avg_per_day": B.q(spent / days) if days else ZERO,
        "no_spend_days": no_spend_days,
        "categories": [
            {"key": k, "label": LABELS.get(k, k), "amount": B.q(v), "share": _pct(v, spent), "count": count_cat[k]}
            for k, v in cats
        ],
        "biggest_expense": (
            {"amount": biggest.amount, "category": biggest.category, "note": biggest.note, "date": biggest.spent_on}
            if biggest
            else None
        ),
        "top_weekday": WEEKDAYS[top_weekday] if top_weekday is not None else None,
        "weekend_share": _pct(weekend, spent),
        "busiest_day": {"date": busiest_day[0], "amount": B.q(busiest_day[1])} if busiest_day else None,
        "food_delivery": {"count": count_cat.get("food_delivery", 0), "amount": B.q(by_cat.get("food_delivery", ZERO))},
        "sent_home": B.q(by_cat.get("money_home", ZERO)),
    }


def _net_stats(db, profile, start, end, stats):
    # Purchase categories and individual transaction facts remain gross.
    offset = B.refund_offset(db, profile, start, end, stats["spent"])
    stats["refunds_applied"] = offset
    stats["spent"] -= offset
    stats["avg_per_day"] = B.q(stats["spent"] / max(1, stats["days"]))
    return offset


def _goal_stats(db: Session, user_id: int, start: date, end: date) -> dict:
    saved = db.execute(
        select(func.coalesce(func.sum(GoalContribution.amount), 0)).where(
            GoalContribution.user_id == user_id,
            GoalContribution.contributed_on >= start,
            GoalContribution.contributed_on <= end,
        )
    ).scalar_one()
    completed = db.execute(
        select(Goal.name, Goal.emoji, Goal.completed_at).where(Goal.user_id == user_id, Goal.completed_at.is_not(None))
    ).all()
    done = [
        {"name": n, "emoji": e}
        for n, e, at in completed
        if start <= at.date() <= end
    ]
    return {"saved_to_goals": B.q(Decimal(str(saved))), "goals_completed": done}


def personality(spendable: Decimal, s: dict, habit: dict) -> dict:
    """A rule-based money personality. First matching rule wins; all are kind."""
    spent = s["spent"]
    cats = {c["key"]: c["share"] for c in s["categories"]}
    days = max(s["days"], 1)
    if s["expense_count"] == 0:
        return {"key": "fresh_start", "emoji": "🌱", "title": "The Fresh Start",
                "line": "A clean slate. Log a few expenses and next time this page will tell your story."}
    if spendable > 0 and spent > spendable:
        return {"key": "learner", "emoji": "🧭", "title": "The Learner",
                "line": "This month ran past the plan, and now you know exactly where. That is how every good budget starts."}
    if cats.get("money_home", 0) >= 25:
        return {"key": "family_hero", "emoji": "🏠", "title": "The Family Hero",
                "line": "A big part of your money went home. Quietly heroic."}
    if spendable > 0 and spent <= spendable * Decimal("0.75"):
        return {"key": "steady_saver", "emoji": "🐢", "title": "The Steady Saver",
                "line": "You spent well under your plan. Future you is already grateful."}
    if s["no_spend_days"] >= max(6, days // 4):
        return {"key": "no_spend_ninja", "emoji": "🥷", "title": "The No-Spend Ninja",
                "line": f"{s['no_spend_days']} days without spending a rupee. Silent and strong."}
    if cats.get("food_delivery", 0) >= 30:
        return {"key": "foodie", "emoji": "🛵", "title": "The Midnight Foodie",
                "line": "Delivery apps know your name. Maybe one more home-cooked meal a week?"}
    if s["weekend_share"] >= 45:
        return {"key": "weekend_warrior", "emoji": "🎉", "title": "The Weekend Warrior",
                "line": "Weekdays calm, weekends alive. You know how to enjoy a Saturday."}
    if cats.get("travel", 0) >= 25:
        return {"key": "explorer", "emoji": "🛺", "title": "The Explorer",
                "line": "Autos, buses, and trains: you were always on the move."}
    if (habit.get("completion") or 0) >= 70:
        return {"key": "routine_builder", "emoji": "💪", "title": "The Routine Builder",
                "line": "Your habits held strong, and your wallet followed."}
    return {"key": "balanced", "emoji": "⚖️", "title": "The Balanced One",
            "line": "Nothing wild, nothing scary. A steady, sensible month."}


def month_wrap(db: Session, user: User, profile: Profile, start: date | None) -> dict | None:
    info = available(db, user, profile)
    months = info["months"]
    if start is None:
        start = info["latest_complete"] or months[0]["start"]
    match = next((m for m in months if m["start"] == start), None)
    if match is None:
        return None

    today = B.local_today(profile)
    if match["complete"]:
        snap = db.execute(
            select(BudgetSnapshot).where(BudgetSnapshot.user_id == user.id, BudgetSnapshot.month_start == start)
        ).scalar_one()
        plan = B.snapshot_plan(db, snap)
    else:
        plan = B.current_month(db, user, profile)

    upto = min(plan.end, today)
    s = _spending_stats(db, user.id, plan.start, upto)
    offset = _net_stats(db, profile, plan.start, upto, s)
    habit = H.period_stats(db, user, plan.start, upto)
    goals = _goal_stats(db, user.id, plan.start, upto)

    idx = months.index(match)
    prev = months[idx + 1] if idx + 1 < len(months) else None
    previous = None
    if prev:
        prev_spent = B.spent_between(db, user.id, prev["start"], prev["end"])
        prev_spent -= B.refund_offset(db, profile, prev["start"], prev["end"], prev_spent)
        previous = {
            "label": prev["label"],
            "spent": prev_spent,
            "change_pct": (_pct(s["spent"] - prev_spent, prev_spent) if prev_spent > 0 else None),
        }

    spendable = plan.spendable - offset
    return {
        "kind": "month",
        "label": match["label"],
        "start": plan.start,
        "end": plan.end,
        "complete": match["complete"],
        "days_elapsed": s["days"],
        "days_total": (plan.end - plan.start).days + 1,
        "salary": plan.salary,
        "credits": plan.credits - offset,
        "fixed": plan.fixed,
        "savings_target": plan.savings_target,
        "spendable": spendable,
        "under_by": B.q(spendable - s["spent"]),
        "within_plan": s["spent"] <= spendable,
        "used_pct": _pct(s["spent"], spendable),
        **s,
        "previous": previous,
        "habits": habit,
        "goals": goals,
        "personality": personality(spendable, s, habit),
        "name": profile.display_name or "",
    }


def year_wrap(db: Session, user: User, profile: Profile, year: int) -> dict:
    info = available(db, user, profile)
    today = B.local_today(profile)
    start = date(year, 1, 1)
    end = min(date(year, 12, 31), today)

    month_rows = []
    total_spendable = ZERO
    for m in reversed(info["months"]):
        if m["start"].year != year:
            continue
        if m["complete"]:
            snap = db.execute(
                select(BudgetSnapshot).where(BudgetSnapshot.user_id == user.id, BudgetSnapshot.month_start == m["start"])
            ).scalar_one()
            spendable = B.snapshot_plan(db, snap).spendable
            spent = snap.spent
        else:
            plan = B.current_month(db, user, profile)
            spendable = plan.spendable
            spent = B.spent_between(db, user.id, plan.start, plan.end)
        total_spendable += spendable
        offset = B.refund_offset(db, profile, m["start"], m["end"], spent)
        spent -= offset
        spendable -= offset
        month_rows.append(
            {
                "label": m["start"].strftime("%b"),
                "start": m["start"],
                "spent": spent,
                "spendable": spendable,
                "under_by": B.q(spendable - spent),
                "within_plan": spent <= spendable,
                "complete": m["complete"],
            }
        )

    s = _spending_stats(db, user.id, start, end) if end >= start else _spending_stats(db, user.id, start, start)
    total_spendable -= _net_stats(db, profile, start, end, s)
    habit = H.period_stats(db, user, start, end)
    goals = _goal_stats(db, user.id, start, end)
    with_money = [r for r in month_rows if r["spent"] > 0]
    biggest_month = max(with_money, key=lambda r: r["spent"], default=None)
    best_month = max((r for r in month_rows if r["spendable"] > 0), key=lambda r: r["under_by"], default=None)

    return {
        "kind": "year",
        "label": str(year),
        "year": year,
        "start": start,
        "end": end,
        "complete": end == date(year, 12, 31),
        "months": month_rows,
        "months_tracked": len(month_rows),
        "months_within_plan": sum(1 for r in month_rows if r["within_plan"] and r["spent"] > 0),
        "spendable": B.q(total_spendable),
        "under_by": B.q(total_spendable - s["spent"]),
        "biggest_month": biggest_month,
        "best_month": best_month,
        **s,
        "habits": habit,
        "goals": goals,
        "personality": personality(B.q(total_spendable), s, habit),
        "name": profile.display_name or "",
    }
