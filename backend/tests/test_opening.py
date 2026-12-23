from datetime import date
from decimal import Decimal

import pytest

from app.models import Profile, User
from app.services import budget as B
from tests.conftest import signup


@pytest.mark.parametrize("mode,amount", [("spent", "5750.25"), ("balance", "9249.75")])
def test_mid_cycle_setup(client, db, monkeypatch, mode, amount):
    today = date(2026, 11, 20)
    monkeypatch.setattr(B, "local_today", lambda profile: today)
    opening = {"mode": mode, "amount": amount, "cycle_start": "2026-10-25"}
    h = signup(client, "opening@example.com", salary_day=25, opening=opening)
    preview = client.post("/api/me/budget-preview", headers=h, json={"salary_day": 25}).json()
    assert preview == {"start": "2026-10-25", "end": "2026-11-24", "today": "2026-11-20"}
    b = client.get("/api/budget/current", headers=h).json()
    assert b["money_left"] == "9249.75"
    assert b["daily_allowance"] == "1849.95"
    assert b["spent_today"] == b["spent"] == "0.00"
    account = client.get("/api/me", headers=h).json()
    profile = account["profile"]
    for body in ({**profile, "opening": opening}, profile):
        assert client.put("/api/me/profile", headers=h, json=body).status_code == 200
    assert len(client.get("/api/privacy/export", headers=h).json()["budget_openings"]) == 1
    user = db.get(User, account["id"])
    p = db.get(Profile, user.id)
    assert B.current_month(db, user, p, today).available_to_save(Decimal("0")) == Decimal("12249.75")
    assert B.current_month(db, user, p, date(2026, 11, 25)).spendable == Decimal("15000")


def test_opening_balance_zero_and_later_transactions(client, monkeypatch):
    today = date(2026, 11, 20)
    monkeypatch.setattr(B, "local_today", lambda p: today)
    monkeypatch.setattr("app.routers.money.local_today", lambda p: today)
    monkeypatch.setattr("app.routers.expenses.local_today", lambda p: today)
    h = signup(client, "empty@example.com", opening={"mode": "balance", "amount": "0", "cycle_start": "2026-11-01"})
    assert client.get("/api/budget/current", headers=h).json()["money_left"] == "0.00"
    credit = {"amount": "200", "kind": "Bonus", "received_on": today.isoformat(), "client_id": "topup"}
    assert client.post("/api/credits", headers=h, json=credit).status_code == 201
    expense = {"amount": "60.50", "category": "other", "spent_on": today.isoformat()}
    assert client.post("/api/expenses", headers=h, json=expense).status_code == 201
    assert client.get("/api/budget/current", headers=h).json()["money_left"] == "139.50"


def test_opening_validation_and_payday(client, auth, monkeypatch):
    monkeypatch.setattr(B, "local_today", lambda p: date(2026, 2, 28))
    assert client.post("/api/me/budget-preview", headers=auth, json={"salary_day": 31}).json()["start"] == "2026-02-28"
    opening = {"mode": "spent", "amount": "10", "cycle_start": "2026-02-28"}
    for amount, status in [("-1", 422), ("1.001", 422), ("10", 409)]:
        body = {"salary_day": 31, "opening": {**opening, "amount": amount}}
        assert client.put("/api/me/profile", headers=auth, json=body).status_code == status
