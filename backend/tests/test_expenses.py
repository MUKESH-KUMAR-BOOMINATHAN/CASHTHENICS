from datetime import date, timedelta


def test_add_list_totals(client, auth):
    for amount, cat in [("120", "travel"), ("180.50", "food_delivery"), ("60", "travel")]:
        assert client.post("/api/expenses", json={"amount": amount, "category": cat}, headers=auth).status_code == 201
    data = client.get("/api/expenses", headers=auth).json()
    assert data["total"] == "360.50"
    assert data["by_category"] == {"food_delivery": "180.50", "travel": "180.00"}
    assert sum(float(i["amount"]) for i in data["items"]) == float(data["total"])

    only_travel = client.get("/api/expenses?category=travel", headers=auth).json()
    assert only_travel["total"] == "180.00" and len(only_travel["items"]) == 2


def test_double_tap_never_duplicates(client, auth):
    body = {"amount": "99", "category": "laundry", "client_id": "phone-uuid-1"}
    first = client.post("/api/expenses", json=body, headers=auth)
    second = client.post("/api/expenses", json=body, headers=auth)
    assert first.status_code == 201 and second.status_code == 200
    assert first.json()["id"] == second.json()["id"]
    assert len(client.get("/api/expenses", headers=auth).json()["items"]) == 1


def test_invalid_amounts_rejected_plainly(client, auth):
    for bad in ("0", "-5", "10.555", "abc"):
        r = client.post("/api/expenses", json={"amount": bad, "category": "other"}, headers=auth)
        assert r.status_code == 422, bad
        assert isinstance(r.json()["detail"], str)
    r = client.post("/api/expenses", json={"amount": "10", "category": "rent"}, headers=auth)
    assert r.status_code == 422  # rent is a fixed cost from the profile, never an expense


def test_future_dates_rejected(client, auth):
    future = (date.today() + timedelta(days=3)).isoformat()
    r = client.post("/api/expenses", json={"amount": "10", "category": "other", "spent_on": future}, headers=auth)
    assert r.status_code == 422


def test_edit_updates_totals(client, auth):
    e = client.post("/api/expenses", json={"amount": "100", "category": "shopping"}, headers=auth).json()
    r = client.patch(f"/api/expenses/{e['id']}", json={"amount": "40", "note": " socks "}, headers=auth)
    assert r.json()["amount"] == "40.00" and r.json()["note"] == "socks"
    assert client.get("/api/budget/current", headers=auth).json()["spent"] == "40.00"


def test_delete_and_undo(client, auth):
    e = client.post("/api/expenses", json={"amount": "300", "category": "shopping"}, headers=auth).json()
    assert client.delete(f"/api/expenses/{e['id']}", headers=auth).status_code == 204
    assert client.get("/api/budget/current", headers=auth).json()["spent"] == "0.00"
    assert client.post(f"/api/expenses/{e['id']}/restore", headers=auth).status_code == 200
    assert client.get("/api/budget/current", headers=auth).json()["spent"] == "300.00"
