from datetime import date, timedelta

from tests.conftest import signup
from tests.test_savings import goal


def test_credit_is_separate_from_spending_and_retry_safe(client, auth):
    today = client.get("/api/dashboard", headers=auth).json()["today"]
    data = dict(amount="50.25", kind="Bonus", received_on=today, client_id="test", note="December")
    first = client.post("/api/credits", json=data, headers=auth)
    assert first.status_code == 201
    assert client.get("/api/credits", headers=auth).json()[0]["note"] == "December"
    assert client.post("/api/credits", json=data, headers=auth).status_code == 200
    assert client.post("/api/credits", json={**data, "amount": "80"}, headers=auth).status_code == 409
    for url in ("/api/budget/current", "/api/wrapped/month"):
        b = client.get(url, headers=auth).json()
        assert (b["spent"], b["spendable"], b["credits"]) == ("0.00", "15050.25", "50.25")
    assert client.get("/api/privacy/export", headers=auth).json()["credits"][0]["kind"] == "Bonus"
    other = signup(client, "credit2@example.com")
    path = f"/api/credits/{first.json()['id']}"
    assert client.get("/api/credits", headers=other).json() == []
    assert client.delete(path, headers=other).status_code == 404
    assert client.delete(path, headers=auth).status_code == 204
    assert client.get("/api/dashboard", headers=auth).json()["budget"]["credits"] == "0.00"


def test_only_received_cycle_credits_can_fund_savings(client, auth):
    b = client.get("/api/dashboard", headers=auth).json()
    today = b["today"]
    data = dict(amount="1", kind="Gift", received_on=today, client_id="new")
    for invalid in ({"amount": "0"}, {"kind": "Salary"}, {"received_on": "2999-12-31"}):
        assert client.post("/api/credits", json={**data, **invalid}, headers=auth).status_code == 422
    prior = date.fromisoformat(b["budget"]["month_start"]) - timedelta(days=1)
    old = {**data, "client_id": "old", "received_on": prior.isoformat()}
    assert client.post("/api/credits", json=old, headers=auth).status_code == 201
    path = goal(client, auth, "House")
    assert client.post(path, headers=auth, json={"amount": "18001"}).status_code == 422
    assert client.post("/api/credits", json=data, headers=auth).status_code == 201
    assert client.post(path, headers=auth, json={"amount": "18001"}).status_code == 201


def test_refund_preference_keeps_cash_and_savings_unchanged(client, auth):
    def get(path):
        return client.get("/api/" + path, headers=auth).raise_for_status().json()

    today = get("dashboard")["today"]
    expense = {"amount": "100.25", "category": "other", "spent_on": today}
    assert client.post("/api/expenses", headers=auth, json=expense).status_code == 201
    refund = {"amount": "40.15", "kind": "Refund", "received_on": today, "client_id": "return"}
    row = client.post("/api/credits", headers=auth, json=refund).raise_for_status().json()
    net = get("budget/current")
    assert (net["spent"], net["credits"], net["money_left"]) == ("60.10", "0.00", "14939.90")
    assert get("expenses")["total"] == "60.10"
    assert get("expenses?category=other")["total"] == "100.25"
    assert get("wrapped/month")["spent"] == "60.10"
    assert get("wrapped/year?year=" + today[:4])["spent"] == "60.10"
    profile = get("me")["profile"]
    for enabled in (False, True):
        profile["refunds_reduce_spending"] = enabled
        assert client.put("/api/me/profile", json=profile, headers=auth).status_code == 200
        b = get("dashboard")["budget"]
        assert b["money_left"] == net["money_left"]
        assert b["left_today"] == net["left_today"]
        assert b["spent"] == ("60.10" if enabled else "100.25")
        assert b["credits"] == ("0.00" if enabled else "40.15")
    path = goal(client, auth, "Rainy day")
    assert client.post(path, headers=auth, json={"amount": "17939.91"}).status_code == 422
    assert client.delete(f"/api/credits/{row['id']}", headers=auth).status_code == 204
    assert get("budget/current")["spent"] == "100.25"
    large = {**refund, "amount": "125.50", "client_id": "larger"}
    assert client.post("/api/credits", headers=auth, json=large).status_code == 201
    b = get("budget/current")
    assert (b["spent"], b["credits"], b["money_left"]) == ("0.00", "25.25", "15025.25")
