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
