from decimal import Decimal

from sqlalchemy import func, select

from app.db import SessionLocal
from app.models import USER_TABLES, User
from app.services.wrapped import personality
from tests.conftest import PASSWORD, signup


def _s(**kw):
    base = {"spent": Decimal("0"), "expense_count": 0, "days": 30, "no_spend_days": 0, "categories": [], "weekend_share": 0}
    base.update(kw)
    return base


def test_personality_rules_are_kind_and_ordered():
    assert personality(Decimal("10000"), _s(), {})["key"] == "fresh_start"
    over = _s(spent=Decimal("12000"), expense_count=20)
    assert personality(Decimal("10000"), over, {})["key"] == "learner"
    home = _s(spent=Decimal("5000"), expense_count=5, categories=[{"key": "money_home", "share": 60}])
    assert personality(Decimal("10000"), home, {})["key"] == "family_hero"
    saver = _s(spent=Decimal("5000"), expense_count=10, categories=[{"key": "travel", "share": 20}])
    assert personality(Decimal("10000"), saver, {})["key"] == "steady_saver"
    foodie = _s(spent=Decimal("9000"), expense_count=30, categories=[{"key": "food_delivery", "share": 40}])
    assert personality(Decimal("10000"), foodie, {})["key"] == "foodie"


def test_month_wrap_for_current_month(client, auth):
    client.post("/api/expenses", json={"amount": "500", "category": "food_delivery", "note": "biryani"}, headers=auth)
    client.post("/api/expenses", json={"amount": "2000", "category": "money_home"}, headers=auth)
    index = client.get("/api/wrapped", headers=auth).json()
    assert index["months"][0]["complete"] is False
    w = client.get("/api/wrapped/month", headers=auth).json()
    assert w["spent"] == "2500.00"
    assert w["categories"][0]["key"] == "money_home" and w["categories"][0]["share"] == 80
    assert w["biggest_expense"]["amount"] == "2000.00"
    assert w["food_delivery"] == {"count": 1, "amount": "500.00"}
    assert w["personality"]["key"] == "family_hero"
    assert w["within_plan"] is True

    year = index["years"][0]
    y = client.get(f"/api/wrapped/year?year={year}", headers=auth).json()
    assert y["spent"] == "2500.00" and y["months_tracked"] >= 1


def test_unknown_month_is_404(client, auth):
    assert client.get("/api/wrapped/month?start=1999-01-01", headers=auth).status_code == 404


def test_delete_account_leaves_nothing_behind(client):
    h = signup(client, "gone@example.com")
    client.post("/api/expenses", json={"amount": "50", "category": "other"}, headers=h)
    habit = client.post("/api/habits", json={"name": "Water", "kind": "number", "target": 8}, headers=h).json()
    today = client.get("/api/habits", headers=h).json()["today"]
    client.put(f"/api/habits/{habit['id']}/logs/{today}", json={"value": 8}, headers=h)
    g = client.post("/api/goals", json={"name": "Trip", "target_amount": "5000"}, headers=h).json()
    client.post(f"/api/goals/{g['id']}/contributions", json={"amount": "500"}, headers=h)
    client.put("/api/budget/limits", json={"limits": {"travel": "100"}}, headers=h)
    client.post("/api/expenses", json={"amount": "90", "category": "travel"}, headers=h)

    keeper = signup(client, "stays@example.com")
    client.post("/api/expenses", json={"amount": "10", "category": "other"}, headers=keeper)

    assert client.request("DELETE", "/api/me", json={"password": "wrong-password"}, headers=h).status_code == 403
    assert client.request("DELETE", "/api/me", json={"password": PASSWORD}, headers=h).status_code == 204

    with SessionLocal() as db:
        gone = db.execute(select(User).where(User.email == "gone@example.com")).scalar_one_or_none()
        assert gone is None
        keeper_id = db.execute(select(User.id).where(User.email == "stays@example.com")).scalar_one()
        for model in USER_TABLES:
            leftover = db.execute(select(func.count()).select_from(model).where(model.user_id != keeper_id)).scalar_one()
            assert leftover == 0, model.__tablename__
    assert client.get("/api/expenses", headers=keeper).json()["total"] == "10.00"
