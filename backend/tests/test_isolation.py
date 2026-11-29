"""User A must never read, edit, or delete user B's records through any endpoint."""

from tests.conftest import signup


def test_users_cannot_touch_each_others_data(client):
    a = signup(client, "a@example.com")
    b = signup(client, "b@example.com")

    exp = client.post("/api/expenses", json={"amount": "250", "category": "food_delivery"}, headers=a).json()
    habit = client.post("/api/habits", json={"name": "Water", "kind": "number", "target": 8, "unit": "glasses"}, headers=a).json()
    goal = client.post("/api/goals", json={"name": "Phone", "target_amount": "15000"}, headers=a).json()

    # B sees nothing of A's.
    assert client.get("/api/expenses", headers=b).json()["items"] == []
    assert client.get("/api/habits", headers=b).json()["habits"] == []
    assert client.get("/api/goals", headers=b).json() == []
    assert client.get("/api/dashboard", headers=b).json()["budget"]["spent"] == "0.00"

    # B cannot change or delete A's records.
    assert client.patch(f"/api/expenses/{exp['id']}", json={"amount": "1"}, headers=b).status_code == 404
    assert client.delete(f"/api/expenses/{exp['id']}", headers=b).status_code == 404
    assert client.post(f"/api/expenses/{exp['id']}/restore", headers=b).status_code == 404
    assert client.patch(f"/api/habits/{habit['id']}", json={"name": "x"}, headers=b).status_code == 404
    assert client.put(f"/api/habits/{habit['id']}/logs/2026-01-01", json={"value": 1}, headers=b).status_code == 404
    assert client.post(f"/api/habits/{habit['id']}/archive", headers=b).status_code == 404
    assert client.delete(f"/api/habits/{habit['id']}", headers=b).status_code == 404
    assert client.patch(f"/api/goals/{goal['id']}", json={"name": "x"}, headers=b).status_code == 404
    assert client.post(f"/api/goals/{goal['id']}/contributions", json={"amount": "10"}, headers=b).status_code == 404
    assert client.delete(f"/api/goals/{goal['id']}", headers=b).status_code == 404

    # A's data is intact.
    items = client.get("/api/expenses", headers=a).json()["items"]
    assert len(items) == 1 and items[0]["amount"] == "250.00"


def test_export_contains_only_own_data(client):
    a = signup(client, "a@example.com")
    b = signup(client, "b@example.com")
    client.post("/api/expenses", json={"amount": "99", "category": "travel", "note": "auto to office"}, headers=a)
    client.post("/api/expenses", json={"amount": "11", "category": "laundry", "note": "b-secret"}, headers=b)
    text = client.get("/api/privacy/export", headers=a).text
    assert "auto to office" in text
    assert "b-secret" not in text
    assert "password_hash" not in text and "token_hash" not in text
