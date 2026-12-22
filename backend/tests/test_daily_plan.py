"""Daily plan (docs/specs/DAILY_PLAN.md): optional daily limit, buffer, and daily pockets.

Expected figures are worked out independently in each test rather than by calling
the code under test, so a wrong formula in budget.py fails here.
"""

import json
from datetime import date, datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select

from app.db import SessionLocal
from app.deps import local_today
from app.models import DailyPocket, Expense, Profile, User
from app.services import budget as B
from tests.conftest import PASSWORD, signup

C = Decimal("0.01")
SPENDABLE = Decimal("15000")  # 30000 salary - 12000 fixed - 3000 savings


def r2(x: Decimal) -> Decimal:
    return x.quantize(C, rounding=ROUND_HALF_UP)


def _user(db, daily_limit="0", pockets=()) -> tuple[User, Profile]:
    u = User(email=f"d{datetime.now().timestamp()}@x.com", password_hash="x",
             created_at=datetime(2026, 1, 1, tzinfo=timezone.utc))
    db.add(u)
    db.flush()
    p = Profile(user_id=u.id, monthly_salary=Decimal("30000"), salary_day=1, rent=Decimal("8000"),
                mess_cost=Decimal("3000"), other_fixed=Decimal("1000"), savings_target=Decimal("3000"),
                daily_limit=Decimal(daily_limit), onboarded=True)
    db.add(p)
    for i, (cat, amt) in enumerate(pockets):
        db.add(DailyPocket(user_id=u.id, category=cat, daily_amount=Decimal(amt), position=i))
    db.commit()
    return u, p


def _spend(db, u, amount, category, day):
    db.add(Expense(user_id=u.id, amount=Decimal(amount), category=category, spent_on=day))
    db.commit()


# ---------- maths ----------
def test_no_plan_keeps_existing_behaviour(db):
    u, p = _user(db)
    _spend(db, u, "400", "travel", date(2026, 11, 3))
    s = B.budget_status(db, u, p, date(2026, 11, 5))
    exp = r2((SPENDABLE - Decimal("400")) / 26)
    assert s["daily_allowance"] == s["auto_allowance"] == exp
    assert s["daily_limit"] == Decimal("0.00") and s["buffer"] == Decimal("0")
    assert s["pockets"] == [] and s["pocket_held"] == Decimal("0.00")
    assert s["free_left_today"] == s["left_today"] == exp


def test_daily_limit_holds_steady_and_unspent_goes_to_buffer(db):
    """₹300/day limit; the user spends ₹240 every day. Today's amount never grows."""
    u, p = _user(db, daily_limit="300", pockets=[("snacks", "40")])
    start = date(2026, 11, 1)
    for n in range(30):
        today = start + timedelta(days=n)
        s = B.budget_status(db, u, p, today)  # before today's spending
        assert s["daily_allowance"] == Decimal("300.00"), today
        # 15000 - 240n spent so far - 300 x (30 - n) days left = 6000 + 60n
        assert s["buffer"] == Decimal(6000 + 60 * n), today
        assert s["pockets"][0]["left"] == Decimal("40.00"), today  # every day starts full
        _spend(db, u, "40", "snacks", today)
        _spend(db, u, "200", "food_delivery", today)
    end = B.budget_status(db, u, p, date(2026, 11, 30))
    assert end["spent"] == Decimal("7200.00") and end["money_left"] == Decimal("7800.00")
    assert end["left_today"] == Decimal("60.00")
    assert end["buffer"] == Decimal("7740.00")  # 15000 - 240 x 29 - 300


def test_limit_above_automatic_share_uses_the_lower_amount(db):
    u, p = _user(db, daily_limit="1000")
    _spend(db, u, "12000", "shopping", date(2026, 11, 2))
    s = B.budget_status(db, u, p, date(2026, 11, 21))  # 3000 left over 10 days = 300/day
    assert s["auto_allowance"] == Decimal("300.00")
    assert s["daily_allowance"] == Decimal("300.00")
    assert s["buffer"] == Decimal("0")


def test_snack_pocket_resets_daily_without_carry_over(db):
    u, p = _user(db, pockets=[("snacks", "40"), ("travel", "60")])
    d1, d2, d3 = date(2026, 11, 10), date(2026, 11, 11), date(2026, 11, 12)

    s = B.budget_status(db, u, p, d1)
    assert [x["left"] for x in s["pockets"]] == [Decimal("40.00"), Decimal("60.00")]
    assert s["pocket_held"] == Decimal("100.00")
    assert s["free_left_today"] == r2(s["left_today"] - Decimal("100"))

    _spend(db, u, "25", "snacks", d1)
    s = B.budget_status(db, u, p, d1)
    assert s["pockets"][0] == {"category": "snacks", "daily_amount": Decimal("40.00"),
                               "spent_today": Decimal("25.00"), "left": Decimal("15.00")}
    assert s["pocket_held"] == Decimal("75.00")

    # Day 2: no snacks yesterday's leftover (15) must NOT be added.
    s = B.budget_status(db, u, p, d2)
    assert s["pockets"][0]["left"] == Decimal("40.00")

    # Day 3: over the pocket by 20; the pocket holds nothing, today's money pays the overflow.
    _spend(db, u, "60", "snacks", d3)
    s = B.budget_status(db, u, p, d3)
    assert s["pockets"][0]["left"] == Decimal("-20.00")
    assert s["pocket_held"] == Decimal("60.00")  # travel only
    assert s["free_left_today"] == r2(s["daily_allowance"] - Decimal("60") - Decimal("60"))


def test_pocket_ignores_other_days_and_deleted_expenses(db):
    u, p = _user(db, pockets=[("snacks", "40")])
    _spend(db, u, "30", "snacks", date(2026, 11, 9))
    db.add(Expense(user_id=u.id, amount=Decimal("30"), category="snacks", spent_on=date(2026, 11, 10),
                   deleted_at=datetime.now(timezone.utc)))
    db.commit()
    s = B.budget_status(db, u, p, date(2026, 11, 10))
    assert s["pockets"][0]["spent_today"] == Decimal("0") and s["pockets"][0]["left"] == Decimal("40.00")


# ---------- API ----------
def test_daily_plan_round_trip_and_live_budget(client):
    h = signup(client, "plan@example.com")
    assert client.get("/api/budget/daily-plan", headers=h).json() == {"daily_limit": "0.00", "pockets": []}

    body = {"daily_limit": "300", "pockets": [{"category": "snacks", "daily_amount": "40"}]}
    r = client.put("/api/budget/daily-plan", json=body, headers=h)
    assert r.status_code == 200, r.text
    assert r.json() == {"daily_limit": "300.00", "pockets": [{"category": "snacks", "daily_amount": "40.00"}]}

    assert client.post("/api/expenses", json={"amount": "25", "category": "snacks", "note": "chai"},
                       headers=h).status_code == 201
    b = client.get("/api/dashboard", headers=h).json()["budget"]
    assert b["daily_limit"] == "300.00"
    assert Decimal(b["daily_allowance"]) == min(Decimal("300"), Decimal(b["auto_allowance"]))
    assert b["pockets"] == [{"category": "snacks", "daily_amount": "40.00", "spent_today": "25.00", "left": "15.00"}]
    assert Decimal(b["free_left_today"]) == Decimal(b["left_today"]) - Decimal("15")

    # A later PUT replaces everything; an empty plan turns it all off.
    client.put("/api/budget/daily-plan", json={"daily_limit": "0", "pockets": []}, headers=h)
    b = client.get("/api/budget/current", headers=h).json()
    assert b["pockets"] == [] and b["buffer"] == "0.00" and b["daily_allowance"] == b["auto_allowance"]


def test_daily_plan_validation(client):
    h = signup(client, "bad@example.com")
    bad = [
        {"daily_limit": "100", "pockets": [{"category": "snacks", "daily_amount": "60"},
                                           {"category": "travel", "daily_amount": "50"}]},  # 110 > 100
        {"pockets": [{"category": "snacks", "daily_amount": "40"}, {"category": "snacks", "daily_amount": "20"}]},
        {"pockets": [{"category": "rent", "daily_amount": "40"}]},
        {"pockets": [{"category": "snacks", "daily_amount": "0"}]},
        {"pockets": [{"category": "snacks", "daily_amount": "40.001"}]},
        {"daily_limit": "-1"},
        {"pockets": [{"category": c, "daily_amount": "10"} for c in
                     ("snacks", "travel", "groceries", "laundry", "health", "shopping", "other")]},  # 7 > 6
    ]
    for body in bad:
        r = client.put("/api/budget/daily-plan", json=body, headers=h)
        assert r.status_code == 422, (body, r.text)
    assert "more than your daily limit" in client.put("/api/budget/daily-plan", json=bad[0], headers=h).json()["detail"]
    # Nothing was half-saved.
    assert client.get("/api/budget/daily-plan", headers=h).json() == {"daily_limit": "0.00", "pockets": []}
    # Pockets without a daily limit are allowed.
    ok = {"pockets": [{"category": "snacks", "daily_amount": "40"}]}
    assert client.put("/api/budget/daily-plan", json=ok, headers=h).status_code == 200


def test_profile_save_does_not_wipe_daily_limit(client, db):
    h = signup(client, "keep@example.com")
    client.put("/api/budget/daily-plan", json={"daily_limit": "300"}, headers=h)
    signup_profile = {"display_name": "T", "monthly_salary": "31000", "salary_day": 1, "rent": "8000",
                      "mess_cost": "3000", "other_fixed": "1000", "savings_target": "3000", "timezone": "Asia/Kolkata"}
    assert client.put("/api/me/profile", json=signup_profile, headers=h).status_code == 200
    assert client.get("/api/budget/daily-plan", headers=h).json()["daily_limit"] == "300.00"


def test_daily_plan_isolation_export_and_deletion(client):
    a = signup(client, "a@example.com")
    b = signup(client, "b@example.com")
    client.put("/api/budget/daily-plan", json={"daily_limit": "250", "pockets": [{"category": "snacks", "daily_amount": "40"}]},
               headers=a)
    assert client.get("/api/budget/daily-plan", headers=b).json() == {"daily_limit": "0.00", "pockets": []}
    client.put("/api/budget/daily-plan", json={"pockets": [{"category": "travel", "daily_amount": "70"}]}, headers=b)
    assert client.get("/api/budget/daily-plan", headers=a).json()["pockets"] == [{"category": "snacks", "daily_amount": "40.00"}]

    export = json.loads(client.get("/api/privacy/export", headers=a).text)
    assert [(p["category"], p["daily_amount"]) for p in export["daily_pockets"]] == [("snacks", "40.00")]
    assert export["profiles"][0]["daily_limit"] == "250.00"

    assert client.request("DELETE", "/api/me", json={"password": PASSWORD}, headers=a).status_code == 204
    with SessionLocal() as s:
        cats = s.execute(select(DailyPocket.category)).scalars().all()
    assert cats == ["travel"]  # only B's pocket remains


def test_unauthenticated_daily_plan_is_refused(client):
    assert client.get("/api/budget/daily-plan").status_code == 401
    assert client.put("/api/budget/daily-plan", json={"daily_limit": "100"}).status_code == 401


def test_snacks_category_is_accepted(client, db):
    h = signup(client, "snack@example.com")
    r = client.post("/api/expenses", json={"amount": "40", "category": "snacks"}, headers=h)
    assert r.status_code == 201 and r.json()["category"] == "snacks"
    assert any(c["key"] == "snacks" for c in client.get("/api/meta").json()["categories"])
    assert r.json()["spent_on"] == local_today(db.query(Profile).one()).isoformat()
