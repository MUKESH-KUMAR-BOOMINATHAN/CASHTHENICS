from tests.conftest import signup


def goal(client, headers, name):
    result = client.post("/api/goals", headers=headers, json={"name": name, "target_amount": "30000"})
    return f"/api/goals/{result.json()['id']}/contributions"


def test_savings_share_one_balance_without_double_counting_target(client, auth):
    a, b = goal(client, auth, "Trip"), goal(client, auth, "Laptop")
    assert client.post(a, headers=auth, json={"amount": "3000"}).status_code == 201
    assert client.get("/api/budget/current", headers=auth).json()["money_left"] == "15000.00"
    assert client.post(b, headers=auth, json={"amount": "15000.01"}).status_code == 422
    assert client.post(b, headers=auth, json={"amount": "15000"}).status_code == 201
    assert client.get("/api/budget/current", headers=auth).json()["money_left"] == "0.00"
    assert client.post("/api/expenses", headers=auth, json={"amount": "31000", "category": "other"}).status_code == 201
    assert client.post(a, headers=auth, json={"amount": "0.01"}).status_code == 422
    assert client.post(a, headers=auth, json={"amount": "-100"}).status_code == 201


def test_no_room_is_not_within_plan_when_spending(client):
    h = signup(client, "zero@example.com", monthly_salary="15000")
    client.post("/api/expenses", headers=h, json={"amount": "1", "category": "other"})
    month = client.get("/api/wrapped/month", headers=h).json()
    assert not month["within_plan"]
    year = client.get("/api/wrapped/year", headers=h, params={"year": month["start"][:4]}).json()
    assert year["months_within_plan"] == 0
    assert year["under_by"] == "-1.00"


def test_wheel_contribution_retries(client, auth):
    url = goal(client, auth, "Trip")
    entry = {"amount": "75.50", "client_id": "one-tap"}
    assert client.post(url, headers=auth, json=entry).status_code == 201
    retry = client.post(url, headers=auth, json=entry)
    assert retry.status_code == 200
    assert retry.json()["saved"] == "75.50"
    assert client.post(url, headers=auth, json={**entry, "amount": "80"}).status_code == 409
