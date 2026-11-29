"""Create a demo account with ~3 months of realistic PG-life data.

Usage (from backend/):  .venv/Scripts/python -m scripts.seed_demo
Sign in with demo@cashthenics.app / demo-pass-2026. Re-running replaces the demo account.
Never run this against production.
"""

import random
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import delete, select

from app.config import get_settings
from app.db import Base, SessionLocal, engine
from app.deps import habit_today, local_today
from app.models import (
    USER_TABLES,
    BudgetLimit,
    Consent,
    Expense,
    Goal,
    GoalContribution,
    Habit,
    HabitLog,
    Profile,
    User,
)
from app.security import hash_password
from app.services import budget as B

EMAIL = "demo@cashthenics.app"
PASSWORD = "demo-pass-2026"
DAYS = 95

# (category, min, max, chance per day, notes)
PATTERNS = [
    ("food_delivery", 140, 420, 0.32, ["Biryani", "Late-night pizza", "Momos", "Rolls", "Dosa combo", ""]),
    ("travel", 25, 160, 0.55, ["Auto to office", "Metro", "Rapido", "Bus", ""]),
    ("mess_extras", 30, 120, 0.25, ["Chai and samosa", "Extra roti", "Juice", ""]),
    ("groceries", 80, 450, 0.12, ["Fruits", "Snacks", "Milk and bread", ""]),
    ("recharge_bills", 199, 399, 0.03, ["Mobile recharge", "Electricity share"]),
    ("laundry", 80, 200, 0.08, ["Ironing", "Laundry"]),
    ("shopping", 300, 1600, 0.05, ["T-shirt", "Shoes", "Earphones", "Bedsheet"]),
    ("entertainment", 180, 650, 0.07, ["Movie", "Cafe with friends", "Bowling"]),
    ("health", 60, 400, 0.03, ["Pharmacy", "Doctor visit"]),
]


def main() -> None:
    if get_settings().env == "prod":
        raise SystemExit("Refusing to seed demo data in production.")
    Base.metadata.create_all(bind=engine)
    rnd = random.Random(42)
    with SessionLocal() as db:
        old = db.execute(select(User).where(User.email == EMAIL)).scalar_one_or_none()
        if old:
            for model in USER_TABLES:
                db.execute(delete(model).where(model.user_id == old.id))
            db.delete(old)
            db.commit()

        start_utc = datetime.now(timezone.utc) - timedelta(days=DAYS)
        user = User(email=EMAIL, password_hash=hash_password(PASSWORD), created_at=start_utc)
        db.add(user)
        db.flush()
        profile = Profile(
            user_id=user.id,
            display_name="Asha",
            monthly_salary=Decimal("32000"),
            salary_day=1,
            rent=Decimal("9000"),
            mess_cost=Decimal("3500"),
            other_fixed=Decimal("1200"),
            savings_target=Decimal("4000"),
            timezone="Asia/Kolkata",
            onboarded=True,
        )
        db.add(profile)
        version = get_settings().policy_version
        db.add_all([Consent(user_id=user.id, type="privacy_and_terms", version=version), Consent(user_id=user.id, type="age_18_plus", version=version)])
        db.commit()

        today = local_today(profile)
        first = today - timedelta(days=DAYS)
        d = first
        while d <= today:
            weekend = d.weekday() >= 5
            for cat, lo, hi, chance, notes in PATTERNS:
                p = chance * (1.6 if weekend and cat in ("food_delivery", "entertainment") else 1)
                if rnd.random() < p:
                    db.add(Expense(user_id=user.id, amount=Decimal(rnd.randint(lo, hi)), category=cat, note=rnd.choice(notes), spent_on=d))
            if d.day == 2:
                db.add(Expense(user_id=user.id, amount=Decimal("3000"), category="money_home", note="For Amma", spent_on=d))
            d += timedelta(days=1)

        habits = [
            ("Water", "number", 8, "glasses", "💧", 0.7),
            ("Sleep", "number", 7, "hours", "😴", 0.55),
            ("Workout", "bool", 1, "", "💪", 0.45),
            ("Home-cooked meal", "bool", 1, "", "🥗", 0.6),
        ]
        h_today = habit_today(profile)
        for pos, (name, kind, target, unit, icon, rate) in enumerate(habits):
            h = Habit(user_id=user.id, name=name, kind=kind, target=target, unit=unit, icon=icon, position=pos, started_on=first)
            db.add(h)
            db.flush()
            d = first
            streak_boost = 0
            while d < h_today:  # leave today for the tester to tick
                p = min(rate + streak_boost, 0.95)
                if rnd.random() < p:
                    val = target if kind == "bool" else target + rnd.choice([0, 0, 1])
                    streak_boost = min(streak_boost + 0.03, 0.3)
                else:
                    val = 0 if kind == "bool" else max(target - rnd.randint(1, 3), 0)
                    streak_boost = 0
                db.add(HabitLog(habit_id=h.id, user_id=user.id, date=d, value=val, target=target))
                d += timedelta(days=1)

        phone = Goal(user_id=user.id, name="New phone", emoji="📱", target_amount=Decimal("18000"), created_at=start_utc)
        fund = Goal(user_id=user.id, name="Emergency fund", emoji="🛟", target_amount=Decimal("30000"), created_at=start_utc)
        db.add_all([phone, fund])
        db.flush()
        for weeks_ago in range(12, 0, -1):
            day = today - timedelta(weeks=weeks_ago)
            db.add(GoalContribution(goal_id=phone.id, user_id=user.id, amount=Decimal("800"), contributed_on=day))
            if weeks_ago % 2 == 0:
                db.add(GoalContribution(goal_id=fund.id, user_id=user.id, amount=Decimal("1500"), contributed_on=day))
        db.add(BudgetLimit(user_id=user.id, category="food_delivery", monthly_limit=Decimal("3000")))
        db.add(BudgetLimit(user_id=user.id, category="shopping", monthly_limit=Decimal("2000")))
        db.commit()

        B.ensure_snapshots(db, user, profile)
        B.check_alerts(db, user, profile)
        n = db.execute(select(Expense).where(Expense.user_id == user.id)).scalars().all()
        print(f"Demo account ready: {EMAIL} / {PASSWORD}  ({len(n)} expenses over {DAYS} days)")


if __name__ == "__main__":
    main()
