from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from app.models import BudgetSnapshot, Expense, Profile, User
from app.services import budget as B
from tests.conftest import signup


def test_month_bounds_follow_salary_day():
    assert B.month_bounds(date(2026, 11, 23), 1) == (date(2026, 11, 1), date(2026, 11, 30))
    assert B.month_bounds(date(2026, 11, 23), 25) == (date(2026, 10, 25), date(2026, 11, 24))
    assert B.month_bounds(date(2026, 11, 25), 25) == (date(2026, 11, 25), date(2026, 12, 24))


def test_salary_day_31_in_short_months():
    # Feb 2026 has 28 days, so payday is Feb 28.
    assert B.month_bounds(date(2026, 2, 28), 31) == (date(2026, 2, 28), date(2026, 3, 30))
    assert B.month_bounds(date(2026, 2, 27), 31) == (date(2026, 1, 31), date(2026, 2, 27))
    assert B.month_bounds(date(2026, 4, 30), 31) == (date(2026, 4, 30), date(2026, 5, 30))
    # Leap year
    assert B.month_bounds(date(2028, 2, 29), 30) == (date(2028, 2, 29), date(2028, 3, 29))


def test_month_bounds_cover_every_day_without_gaps():
    for salary_day in (1, 15, 28, 29, 30, 31):
        d = date(2026, 1, 1)
        prev: tuple[date, date] | None = None
        while d < date(2027, 1, 1):
            start, end = B.month_bounds(d, salary_day)
            assert start <= d <= end
            if prev and start != prev[0]:  # a new month begins the day after the last one ended
                assert start == prev[1] + timedelta(days=1)
            prev = (start, end)
            d += timedelta(days=1)


def _user(db, **p) -> tuple[User, Profile]:
    u = User(email=f"u{datetime.now().timestamp()}@x.com", password_hash="x", created_at=datetime(2026, 1, 1, tzinfo=timezone.utc))
    db.add(u)
    db.flush()
    prof = Profile(user_id=u.id, monthly_salary=Decimal("30000"), salary_day=1, rent=Decimal("8000"),
                   mess_cost=Decimal("3000"), other_fixed=Decimal("1000"), savings_target=Decimal("3000"), onboarded=True)
    for k, v in p.items():
        setattr(prof, k, v)
    db.add(prof)
    db.commit()
    return u, prof


def test_budget_status_figures(db):
    u, p = _user(db)
    today = date(2026, 11, 21)  # 10 days left including today (21..30)
    db.add_all([
        Expense(user_id=u.id, amount=Decimal("4000.50"), category="food_delivery", spent_on=date(2026, 11, 5)),
        Expense(user_id=u.id, amount=Decimal("0.25"), category="travel", spent_on=date(2026, 11, 6)),
        Expense(user_id=u.id, amount=Decimal("200"), category="travel", spent_on=today),
        Expense(user_id=u.id, amount=Decimal("999"), category="travel", spent_on=date(2026, 10, 31)),  # other month
    ])
    db.commit()
    s = B.budget_status(db, u, p, today)
    assert s["fixed"] == Decimal("12000.00")
    assert s["spendable"] == Decimal("15000.00")
    assert s["spent"] == Decimal("4200.75")
    assert s["money_left"] == Decimal("10799.25")
    assert s["days_left"] == 10
    # (15000 - 4000.75) / 10 = 1099.93 (rounded); minus 200 spent today.
    assert s["daily_allowance"] == Decimal("1099.93")
    assert s["left_today"] == Decimal("899.93")
    assert s["state"] == "ok"


def test_last_day_still_has_one_day_left(db):
    u, p = _user(db)
    s = B.budget_status(db, u, p, date(2026, 11, 30))
    assert s["days_left"] == 1


def test_over_budget_and_zero_salary_states(db):
    u, p = _user(db)
    db.add(Expense(user_id=u.id, amount=Decimal("16000"), category="shopping", spent_on=date(2026, 11, 2)))
    db.commit()
    s = B.budget_status(db, u, p, date(2026, 11, 10))
    assert s["state"] == "over"
    assert s["over_by"] == Decimal("1000.00")
    assert s["left_today"] == Decimal("0.00")

    u2, p2 = _user(db, monthly_salary=Decimal("0"))
    s2 = B.budget_status(db, u2, p2, date(2026, 11, 10))
    assert s2["state"] == "no_room"


def test_deleted_expenses_do_not_count(db):
    u, p = _user(db)
    db.add(Expense(user_id=u.id, amount=Decimal("500"), category="shopping", spent_on=date(2026, 11, 2),
                   deleted_at=datetime.now(timezone.utc)))
    db.commit()
    assert B.budget_status(db, u, p, date(2026, 11, 10))["spent"] == Decimal("0.00")


def test_snapshots_freeze_closed_months(db):
    u, p = _user(db)
    db.add(Expense(user_id=u.id, amount=Decimal("700"), category="travel", spent_on=date(2026, 9, 10)))
    db.commit()
    B.ensure_snapshots(db, u, p, today=date(2026, 11, 5))
    snaps = db.query(BudgetSnapshot).filter_by(user_id=u.id).order_by(BudgetSnapshot.month_start).all()
    # Jan..Oct closed (user joined Jan 1), November still open.
    assert [s.month_start for s in snaps][-1] == date(2026, 10, 1)
    sept = next(s for s in snaps if s.month_start == date(2026, 9, 1))
    assert sept.spent == Decimal("700.00") and sept.salary == Decimal("30000.00")

    # A raise later does not rewrite September.
    p.monthly_salary = Decimal("50000")
    db.commit()
    B.ensure_snapshots(db, u, p, today=date(2026, 11, 6))
    db.refresh(sept)
    assert sept.salary == Decimal("30000.00")


def test_profile_change_via_api_keeps_history(client):
    h = signup(client, "p@example.com")
    r = client.put("/api/me/profile", headers=h, json={"monthly_salary": "45000", "salary_day": 1})
    assert r.status_code == 200
    assert client.get("/api/budget/current", headers=h).json()["salary"] == "45000.00"


def test_category_alerts_fire_once(client):
    h = signup(client, "al@example.com")
    client.put("/api/budget/limits", headers=h, json={"limits": {"food_delivery": "1000"}})
    client.post("/api/expenses", headers=h, json={"amount": "750", "category": "food_delivery"})
    alerts = client.get("/api/dashboard", headers=h).json()["alerts"]
    assert [a["threshold"] for a in alerts] == [70]
    client.post("/api/expenses", headers=h, json={"amount": "10", "category": "food_delivery"})
    assert len(client.get("/api/dashboard", headers=h).json()["alerts"]) == 1  # not repeated
    client.post("/api/expenses", headers=h, json={"amount": "300", "category": "food_delivery"})
    assert sorted(a["threshold"] for a in client.get("/api/dashboard", headers=h).json()["alerts"]) == [70, 100]
    aid = client.get("/api/dashboard", headers=h).json()["alerts"][0]["id"]
    assert client.post(f"/api/alerts/{aid}/seen", headers=h).status_code == 204
    assert len(client.get("/api/dashboard", headers=h).json()["alerts"]) == 1
